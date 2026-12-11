(function () {
  "use strict";
  window.VNSL = window.VNSL || {};
  let root = null;
  const tabs = ["today", "assets", "market", "cong-dong", "plan", "muc-tieu", "read"];
  function save(mode) { try { localStorage.setItem("vnsl-detail-mode", mode); } catch (_) {} }
  function mode(value) {
    root.dataset.mode = value === "expert" ? "expert" : "compact";
    root.querySelectorAll("[data-mode]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.mode === root.dataset.mode));
    });
  }
  function navigate() {
    if (!root || !root.isConnected || root.hidden) return;
    const hash = location.hash.slice(1);
    const detail = hash && Array.from(root.querySelectorAll(".expert[id]")).find(el => el.id === hash);
    const panel = detail ? detail.closest(".tab-panel") : null;
    const tab = panel ? panel.id : tabs.includes(hash) ? hash : "today";
    if (detail) mode("expert");
    root.querySelectorAll(".tab-panel").forEach(el => el.classList.toggle("active", el.id === tab));
    root.querySelectorAll("[data-tab]").forEach(el => {
      if (el.dataset.tab === tab) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
    const link = root.querySelector('[data-tab="' + tab + '"]');
    root.querySelector("#page-title").textContent = link.textContent.replace(/^[^\p{L}]+/u, "");
    if (detail) detail.querySelectorAll(":scope > details").forEach(el => { el.open = true; });
    if (detail) detail.scrollIntoView();
    else window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", navigate);
  VNSL.initDashboard = function (app) {
    root = app;
    try {
      let initial = "compact";
      try { initial = localStorage.getItem("vnsl-detail-mode") || "compact"; } catch (_) {}
      mode(initial);
      // Delegate once per decrypted document. No private values enter persistent state.
      root.onclick = event => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.mode) { mode(button.dataset.mode); save(root.dataset.mode); }
        if (button.dataset.filter) {
          const market = root.querySelector("#market");
          let visible = 0;
          market.querySelectorAll("[data-filter]").forEach(el => el.setAttribute("aria-pressed", String(el === button)));
          market.querySelectorAll(".news[data-group]").forEach(el => {
            el.hidden = button.dataset.filter !== "all" && !el.dataset.group.split(" ").includes(button.dataset.filter);
            el.classList.toggle("compact-extra", !el.hidden && visible++ >= 3);
          });
        }
      };
      navigate();
      root.dataset.ready = "true";
    } catch (_) {
      // If enhancement fails, native anchors and every section remain available.
      delete root.dataset.ready;
    }
  };
})();
