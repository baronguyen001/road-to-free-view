(function () {
  "use strict";
  const gate = document.getElementById("gate"), app = document.getElementById("app");
  const input = document.getElementById("password"), error = document.getElementById("error");
  const submit = document.getElementById("unlock"), logout = document.getElementById("logout");
  const rememberBox = document.getElementById("remember"), rememberRow = document.getElementById("remember-row");
  const store = VNSL.unlockStore;
  // Không có IndexedDB thì không hứa "nhớ thiết bị".
  if (rememberRow && !(store && store.isSupported())) rememberRow.hidden = true;
  let generation = 0;
  function withTimeout(promise, ms, fallback) {
    return Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(fallback), ms))]);
  }
  async function fetchData() {
    if (!window.isSecureContext || !crypto.subtle) throw new Error("Cần mở trang bằng HTTPS hoặc localhost.");
    const response = await fetch("data.enc", { cache: "no-store" });
    if (!response.ok) throw new Error("Chưa tải được dữ liệu. Hãy thử lại.");
    return response.arrayBuffer();
  }
  function showGate(message) {
    input.value = "";
    app.replaceChildren(); app.hidden = true; gate.hidden = false; logout.hidden = true;
    error.textContent = message || "";
    input.focus();
  }
  function notify(text) {
    const note = document.createElement("p");
    note.className = "remember-note"; note.setAttribute("role", "status"); note.textContent = text;
    app.prepend(note);
    setTimeout(() => note.remove(), 8000);
  }
  /* Nhớ thiết bị: ưu tiên IndexedDB (khoá không xuất được), đọc lại để chắc đã lưu; không được thì
   * dùng bản dự phòng (khoá thô, không phải mật khẩu). Báo kết quả cho người dùng thấy. */
  async function rememberDevice(buffer, password) {
    const fp = VNSL.fingerprint(buffer);
    try {
      const raw = await VNSL.rawKeyFor(buffer, password);
      const key = await VNSL.importRawKey(raw);
      const saved = await withTimeout(store.save(key, fp), 5000, false);
      const back = saved ? await withTimeout(store.load(fp), 4000, null) : null;
      if (back && VNSL.isCryptoKey(back)) { store.clearFallback(); notify("Đã nhớ thiết bị này. Lần sau trang mở thẳng."); return; }
      if (store.saveFallback(raw, fp)) { notify("Đã nhớ thiết bị này (cách dự phòng). Lần sau trang mở thẳng."); return; }
    } catch (_) {}
    notify("Trình duyệt này không cho lưu (có thể đang ở chế độ Riêng tư). Lần sau vẫn phải gõ mật khẩu.");
  }
  /* secret: mật khẩu vừa gõ, mật khẩu trong phiên tab, hoặc khoá AES đã nhớ trên thiết bị. */
  async function unlock(secret, opts) {
    const attempt = ++generation;
    const fromKey = VNSL.isCryptoKey(secret);
    submit.disabled = true;
    error.textContent = "Đang mở nội dung…";
    try {
      const buffer = (opts && opts.buffer) || await fetchData();
      const payload = await VNSL.decryptBuffer(buffer, secret);
      if (attempt !== generation) return;
      if (typeof payload.html !== "string") throw new Error("Nội dung không hợp lệ.");
      app.innerHTML = payload.html;
      input.value = "";
      error.textContent = "";
      gate.hidden = true; app.hidden = false; logout.hidden = false;
      if (VNSL.initDashboard) VNSL.initDashboard(app);
      if (!fromKey) {
        VNSL.savePassword(secret);
        // Lưu khoá sau khi đã hiện nội dung, có hạn giờ: IndexedDB trên iOS Safari đôi khi treo,
        // không được để màn hình kẹt ở "Đang mở nội dung…".
        if (opts && opts.remember && store) rememberDevice(buffer, secret);
      }
    } catch (err) {
      VNSL.clearPassword();
      if (fromKey && store) { store.clearFallback(); await withTimeout(store.clear(), 3000, false); }  // khoá không còn mở được thì bỏ, không thử mãi
      showGate(err.message || "Không mở được nội dung.");
    } finally { submit.disabled = false; }
  }
  document.getElementById("gate-form").addEventListener("submit", event => {
    event.preventDefault(); unlock(input.value, { remember: !!(rememberBox && rememberBox.checked) });
  });
  logout.addEventListener("click", async () => {
    generation++;
    VNSL.clearPassword();
    if (store) { store.clearFallback(); await withTimeout(store.clear(), 3000, false); }  // đăng xuất = quên luôn thiết bị này
    showGate("Đã đăng xuất.");
    history.replaceState(null, "", location.pathname);
  });
  (async function autoUnlock() {
    let remembered = VNSL.loadPassword();
    if (remembered) { unlock(remembered); remembered = null; return; }
    if (!store || !store.isSupported()) return;
    try {
      const buffer = await fetchData();
      const fp = VNSL.fingerprint(buffer);
      let key = await withTimeout(store.load(fp), 4000, null);
      if (!key) { const raw = store.loadFallback(fp); if (raw) key = await VNSL.importRawKey(raw); }
      if (key) unlock(key, { buffer });
    } catch (_) { /* không mở tự động được thì để người dùng gõ mật khẩu */ }
  })();
})();
