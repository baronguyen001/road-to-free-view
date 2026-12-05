/* Port of E:/news-vault/newsvault/assets/crypto.js, 2026-12-05.
 * NVLT v1: header 37 bytes, PBKDF2-SHA256, AES-256-GCM, zlib JSON.
 * Fixed Python interoperability vector: tests/fixtures/site_crypto_vector.json.
 */
(function () {
  "use strict";
  const PW_KEY = "vnsl.site.pw";
  async function decryptBuffer(buffer, password) {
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
    const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations }, passwordKey,
      { name: "AES-GCM", length: 256 }, false, ["decrypt"]
    );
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
  window.VNSL = { decryptBuffer, savePassword, loadPassword, clearPassword };
})();
