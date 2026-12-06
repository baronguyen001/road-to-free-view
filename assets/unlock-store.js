/* Port of E:/news-vault/newsvault/assets/unlock-store.js, 2026-12-06.
 * IndexedDB giữ khoá AES đã dẫn xuất (không xuất ra được) cho "Nhớ thiết bị".
 * Không bao giờ lưu mật khẩu. Khoá gắn với fingerprint (salt:vòng); lệch thì xoá. */
(function () {
  "use strict";
  const DB_NAME = "vnsl-unlock", STORE = "keys", ID = "site";
  function isSupported() { try { return typeof indexedDB !== "undefined" && indexedDB !== null; } catch (_) { return false; } }
  function open() {
    return new Promise(resolve => {
      if (!isSupported()) return resolve(null);
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (_) { return resolve(null); }
      req.onupgradeneeded = () => { try { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" }); } catch (_) {} };
      req.onsuccess = () => resolve(req.result);
      req.onerror = req.onblocked = () => resolve(null);
    });
  }
  function run(work, fallback) {
    return open().then(db => new Promise(resolve => {
      if (!db) return resolve(fallback);
      let result = fallback, tx;
      const done = value => { try { db.close(); } catch (_) {} resolve(value); };
      try {
        tx = db.transaction(STORE, "readwrite");
        tx.oncomplete = () => done(result);
        tx.onabort = tx.onerror = () => done(fallback);
        work(tx.objectStore(STORE), value => { result = value; });
      } catch (_) { done(fallback); }
    })).catch(() => fallback);
  }
  function save(key, fp) { return run((store, set) => { store.put({ id: ID, key, fingerprint: fp }); set(true); }, false); }
  function load(fp) {
    return run((store, set) => {
      const req = store.get(ID);
      req.onsuccess = () => {
        const rec = req.result;
        if (rec && rec.key && rec.fingerprint === fp) set(rec.key);
        else if (rec) store.delete(ID);
      };
    }, null);
  }
  function clear() { return run((store, set) => { store.delete(ID); set(true); }, false); }
  /* Dự phòng localStorage: khoá thô base64 + fingerprint, chỉ dùng khi IndexedDB không giữ được khoá. */
  const LS_KEY = "vnsl-unlock-fallback";
  function saveFallback(raw, fp) {
    try {
      const b64 = btoa(String.fromCharCode.apply(null, new Uint8Array(raw)));
      localStorage.setItem(LS_KEY, JSON.stringify({ k: b64, fp }));
      return localStorage.getItem(LS_KEY) !== null;
    } catch (_) { return false; }
  }
  function loadFallback(fp) {
    try {
      const rec = JSON.parse(localStorage.getItem(LS_KEY) || "null");
      if (!rec || !rec.k) return null;
      if (rec.fp !== fp) { localStorage.removeItem(LS_KEY); return null; }
      return Uint8Array.from(atob(rec.k), c => c.charCodeAt(0)).buffer;
    } catch (_) { return null; }
  }
  function clearFallback() { try { localStorage.removeItem(LS_KEY); } catch (_) {} }
  window.VNSL = Object.assign(window.VNSL || {}, { unlockStore: { isSupported, save, load, clear, saveFallback, loadFallback, clearFallback } });
})();
