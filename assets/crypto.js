/* Port of E:/news-vault/newsvault/assets/crypto.js, 2026-12-05.
 * NVLT v1: header 37 bytes, PBKDF2-SHA256, AES-256-GCM, zlib JSON.
 * Fixed Python interoperability vector: tests/fixtures/site_crypto_vector.json.
 */
(function () {
  "use strict";
  const PW_KEY = "vnsl.site.pw";
  function header(buffer) {
    if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 53) throw new Error("Tệp mã hoá không hợp lệ.");
    const view = new DataView(buffer);
    const magic = new TextDecoder().decode(new Uint8Array(buffer, 0, 4));
    const iterations = view.getUint32(5, false);
    if (magic !== "NVLT" || view.getUint8(4) !== 1 || iterations < 1 || iterations > 250000) {
      throw new Error("Định dạng mã hoá không được hỗ trợ.");
    }
    const salt = new Uint8Array(buffer, 9, 16);
    const iv = new Uint8Array(buffer, 25, 12);
    const ciphertext = new Uint8Array(buffer, 37);
    return { iterations, salt, iv, ciphertext };
  }
  /* Khoá AES dẫn xuất từ mật khẩu, không xuất ra được (extractable=false):
   * "Nhớ thiết bị" lưu khoá này vào IndexedDB, không bao giờ lưu mật khẩu. */
  async function deriveKey(password, salt, iterations) {
    const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations }, passwordKey,
      { name: "AES-GCM", length: 256 }, false, ["decrypt"]
    );
  }
  function isCryptoKey(value) {
    return typeof CryptoKey !== "undefined" ? value instanceof CryptoKey
      : !!value && typeof value === "object" && typeof value.algorithm === "object";
  }
  async function keyFor(buffer, password) { const h = header(buffer); return deriveKey(password, h.salt, h.iterations); }
  /* Bản dự phòng khi IndexedDB không giữ được CryptoKey (một số iPhone/Safari): 32 byte khoá thô,
   * vẫn KHÔNG phải mật khẩu; importRawKey trả lại khoá không xuất được để giải mã. */
  async function rawKeyFor(buffer, password) {
    const h = header(buffer);
    const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: h.salt, iterations: h.iterations }, passwordKey, 256);
  }
  function importRawKey(raw) { return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["decrypt"]); }
  /* Gắn khoá đã nhớ với salt + số vòng; đổi mật khẩu thì salt đổi và khoá cũ bị bỏ. */
  function fingerprint(buffer) {
    const h = header(buffer);
    return Array.from(h.salt, b => b.toString(16).padStart(2, "0")).join("") + ":" + h.iterations;
  }
  async function decryptBuffer(buffer, secret) {
    const { iterations, salt, iv, ciphertext } = header(buffer);
    const key = isCryptoKey(secret) ? secret : await deriveKey(secret, salt, iterations);
    let compressed;
    try {
      compressed = await crypto.subtle.decrypt({ name: "AES-GCM", iv, tagLength: 128 }, key, ciphertext);
    } catch (_) { throw new Error("Sai mật khẩu hoặc dữ liệu đã hỏng."); }
    if (typeof DecompressionStream === "undefined") throw new Error("Hãy cập nhật trình duyệt để giải mã nội dung.");
    const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate"));
    return JSON.parse(await new Response(stream).text());
  }
  function savePassword(value) { try { sessionStorage.setItem(PW_KEY, value); } catch (_) {} }
  function loadPassword() { try { return sessionStorage.getItem(PW_KEY); } catch (_) { return null; } }
  function clearPassword() { try { sessionStorage.removeItem(PW_KEY); } catch (_) {} }
  window.VNSL = Object.assign(window.VNSL || {}, { decryptBuffer, keyFor, rawKeyFor, importRawKey, fingerprint, isCryptoKey, savePassword, loadPassword, clearPassword });
})();
