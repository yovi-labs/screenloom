// Small shared helpers: errors, escaping, hashing, paths.
const path = require("node:path");
const crypto = require("node:crypto");

/**
 * Error with a stable machine-readable code, so callers (agents, CI, the
 * public API) can branch on the failure class instead of parsing text.
 *   E_CONFIG   invalid or incomplete configuration
 *   E_LAYOUT   copy does not fit / collides / leaves the canvas
 *   E_CONTRAST text below its measured WCAG contrast threshold
 *   E_GLYPH    a character has no glyph in any supplied font
 *   E_OUTPUT   output directory state (lock, stale exports, overwrite guard)
 *   E_DEPS     sharp / @resvg/resvg-js cannot be loaded
 *   E_EXPORT   store-layout export problem (missing/changed files)
 */
class ScreenloomError extends Error {
  constructor(message, code = "E_CONFIG") {
    super(message);
    this.name = "ScreenloomError";
    this.code = code;
  }
}
function assert(condition, message, code) {
  if (!condition) throw new ScreenloomError(message, code);
}

const xml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]
  );
const digest = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const canonical = (file) =>
  process.platform === "win32" ? path.resolve(file).toLowerCase() : path.resolve(file);
const language = (locale) => locale.split("-")[0].toLowerCase();
/** Round to 2 decimals for compact, deterministic SVG numbers. */
const f = (n) => Number(Number(n).toFixed(2));
const pad2 = (n) => String(n).padStart(2, "0");
const posix = (p) => p.replace(/\\/g, "/");
const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const singleLine = (v) => typeof v === "string" && v.trim() && !/[\r\n]/.test(v);

module.exports = {
  ScreenloomError,
  assert,
  xml,
  digest,
  canonical,
  language,
  f,
  pad2,
  posix,
  isObject,
  singleLine,
};
