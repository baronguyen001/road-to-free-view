(function () {
  "use strict";
  const gate = document.getElementById("gate"), app = document.getElementById("app");
  const input = document.getElementById("password"), error = document.getElementById("error");
  const submit = document.getElementById("unlock"), logout = document.getElementById("logout");
  let generation = 0;
  async function unlock(password) {
    const attempt = ++generation;
    submit.disabled = true;
    error.textContent = "Đang mở nội dung…";
    try {
      if (!window.isSecureContext || !crypto.subtle) throw new Error("Cần mở trang bằng HTTPS hoặc localhost.");
      const response = await fetch("data.enc", { cache: "no-store" });
      if (!response.ok) throw new Error("Chưa tải được dữ liệu. Hãy thử lại.");
      const payload = await VNSL.decryptBuffer(await response.arrayBuffer(), password);
      if (attempt !== generation) return;
      if (typeof payload.html !== "string") throw new Error("Nội dung không hợp lệ.");
      app.innerHTML = payload.html;
      VNSL.savePassword(password);
      input.value = "";
      error.textContent = "";
      gate.hidden = true; app.hidden = false; logout.hidden = false;
    } catch (err) {
      VNSL.clearPassword();
      input.value = "";
      app.replaceChildren(); app.hidden = true; gate.hidden = false; logout.hidden = true;
      error.textContent = err.message || "Không mở được nội dung.";
      input.focus();
    } finally { submit.disabled = false; }
  }
  document.getElementById("gate-form").addEventListener("submit", event => {
    event.preventDefault(); unlock(input.value);
  });
  logout.addEventListener("click", () => {
    generation++;
    VNSL.clearPassword(); app.replaceChildren(); input.value = "";
    app.hidden = true; gate.hidden = false; logout.hidden = true;
    error.textContent = "Đã đăng xuất."; history.replaceState(null, "", location.pathname); input.focus();
  });
  let remembered = VNSL.loadPassword();
  if (remembered) unlock(remembered);
  remembered = null;
})();
