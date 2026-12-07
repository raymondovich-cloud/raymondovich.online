/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

/**
 * SHA-256 over exact UTF-8 bytes for strings or exact bytes for Uint8Array.
 * Callers must pass the final serialized/export representation, including BOM
 * and line endings when those bytes are part of the artifact.
 */
export async function sha256Hex(value, cryptoProvider = globalThis.crypto) {
  if (typeof value !== "string" && !(value instanceof Uint8Array)) {
    throw new TypeError("SHA-256 input must be a string or Uint8Array");
  }
  if (!cryptoProvider?.subtle || typeof cryptoProvider.subtle.digest !== "function") {
    throw new Error("Web Crypto SHA-256 is unavailable");
  }
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await cryptoProvider.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
