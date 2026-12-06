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
      if (!fromKey) {
        VNSL.savePassword(secret);
        // Lưu khoá sau khi đã hiện nội dung, có hạn giờ: IndexedDB trên iOS Safari đôi khi treo,
        // không được để màn hình kẹt ở "Đang mở nội dung…".
        if (opts && opts.remember && store) {
          VNSL.keyFor(buffer, secret).then(key => withTimeout(store.save(key, VNSL.fingerprint(buffer)), 5000, false))
            .catch(() => {});
        }
      }
    } catch (err) {
      VNSL.clearPassword();
      if (fromKey && store) await withTimeout(store.clear(), 3000, false);  // khoá không còn mở được thì bỏ, không thử mãi
      showGate(err.message || "Không mở được nội dung.");
    } finally { submit.disabled = false; }
  }
  document.getElementById("gate-form").addEventListener("submit", event => {
    event.preventDefault(); unlock(input.value, { remember: !!(rememberBox && rememberBox.checked) });
  });
  logout.addEventListener("click", async () => {
    generation++;
    VNSL.clearPassword();
    if (store) await withTimeout(store.clear(), 3000, false);  // đăng xuất = quên luôn thiết bị này
    showGate("Đã đăng xuất.");
    history.replaceState(null, "", location.pathname);
  });
  (async function autoUnlock() {
    let remembered = VNSL.loadPassword();
    if (remembered) { unlock(remembered); remembered = null; return; }
    if (!store || !store.isSupported()) return;
    try {
      const buffer = await fetchData();
      const key = await withTimeout(store.load(VNSL.fingerprint(buffer)), 4000, null);
      if (key) unlock(key, { buffer });
    } catch (_) { /* không mở tự động được thì để người dùng gõ mật khẩu */ }
  })();
})();
