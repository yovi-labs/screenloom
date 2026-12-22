// Typesetting with real glyph metrics: fit each line to its column, enforce
// minimum sizes, canvas bounds and measured WCAG contrast, and record it all.
const { assert, xml, f, singleLine } = require("./util.cjs");
const { contrast, requiredContrast, rgbToHex } = require("./color.cjs");

function measureText(text, family, size, weight, letterSpacing, fontOptions, Resvg) {
  const spacing = letterSpacing ? ` letter-spacing="${f(letterSpacing)}"` : "";
  const sample = `<svg xmlns="http://www.w3.org/2000/svg" width="24000" height="2000"><text x="2000" y="1000" font-family="${xml(
    family
  )}" font-size="${f(size)}" font-weight="${weight}"${spacing}>${xml(text)}</text></svg>`;
  const box = new Resvg(sample, { font: fontOptions }).getBBox();
  return { width: box.width, height: box.height, top: box.y - 1000, left: box.x - 2000 };
}

class TextSetter {
  /**
   * @param {object} o
   * @param {Function} o.Resvg
   * @param {object} o.fontOptions resvg font options
   * @param {string} o.family font family for the lines on this card
   * @param {(line: string) => string} [o.pickFamily] per-line override (see checkGlyphs)
   * @param {number} o.typeScale design px -> canvas px
   * @param {number} o.width canvas width
   * @param {number} o.height canvas height
   */
  constructor(o) {
    Object.assign(this, o);
    this.lines = [];
    this.contrast = [];
    this.sizes = [];
    this.rects = [];
  }

  /**
   * Place one line. `desired`/`min` are design sizes (scaled by typeScale);
   * the line shrinks to fit `maxWidth` but never below `min`.
   * @returns {{svg: string, size: number, width: number} | null}
   */
  place(text, opts) {
    if (!text) return null;
    const { label, color, contrastBg, desired, min, maxWidth, weight, x, y, anchor, letterSpacing = 0 } = opts;
    const { fontOptions, Resvg, typeScale } = this;
    assert(singleLine(text), `${label}: expected a single text line`);
    const family = this.pickFamily ? this.pickFamily(text) : this.family;
    const size = desired * typeScale;
    let box = measureText(text, family, size, weight, letterSpacing, fontOptions, Resvg);
    assert(box.width > 0 && box.height > 0, `${label}: no visible glyphs; check that the font covers this script`, "E_GLYPH");
    const fitted = Math.min(size, (size * maxWidth) / box.width);
    assert(fitted >= min * typeScale - 1e-6, `${label}: text is too long for a readable line; shorten the copy`, "E_LAYOUT");
    if (fitted < size) box = measureText(text, family, fitted, weight, letterSpacing, fontOptions, Resvg);
    assert(box.width <= maxWidth + 0.75, `${label}: text does not fit the available width`, "E_LAYOUT");

    this.sizes.push({ label, size: Number(fitted.toFixed(2)) });

    const top = y + box.top;
    const bottom = top + box.height;
    assert(top >= 0 && bottom <= this.height, `${label}: text leaves the canvas; choose another template or shorten the copy`, "E_LAYOUT");
    const left = anchor === "middle" ? x - box.width / 2 : anchor === "end" ? x - box.width : x;
    assert(left >= 0 && left + box.width <= this.width, `${label}: text leaves the canvas horizontally; shorten the copy`, "E_LAYOUT");
    const rect = { label, left, top, width: box.width, height: box.height };
    this.rects.push(rect);
    this.lines.push({ rect, color, contrastBg, fitted, weight });

    const spacing = letterSpacing ? ` letter-spacing="${f(letterSpacing)}"` : "";
    return {
      svg: `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-family="${xml(family)}" font-size="${f(
        fitted
      )}" font-weight="${weight}" fill="${color}"${spacing}>${xml(text)}</text>`,
      size: fitted,
      width: box.width,
    };
  }

  /**
   * Measure every placed line against the least favorable background pixel
   * behind it, or its own `contrastBg` surface, and fail below the WCAG minimum.
   * shortcut: the device shadow is not part of `backgroundSvg`; include it if copy moves closer to the device.
   * @param {string} backgroundSvg the card's background layers, without copy or capture
   */
  checkContrast(backgroundSvg) {
    // Quarter size is fast and blends 2px decoration lines instead of treating them as a surface.
    const image = new this.Resvg(backgroundSvg, { fitTo: { mode: "zoom", value: 0.25 }, font: { loadSystemFonts: false } }).render();
    const { width, height, pixels } = image;
    const worstBehind = (rect, color) => {
      const seen = new Set();
      let worst = null;
      const right = Math.min(width, Math.ceil((rect.left + rect.width) / 4));
      const bottom = Math.min(height, Math.ceil((rect.top + rect.height) / 4));
      for (let y = Math.floor(rect.top / 4); y < bottom; y++)
        for (let x = Math.floor(rect.left / 4); x < right; x++) {
          const i = (y * width + x) * 4;
          const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2];
          if (seen.has(key)) continue;
          seen.add(key);
          const bg = rgbToHex([pixels[i], pixels[i + 1], pixels[i + 2]]);
          if (!worst || contrast(color, bg) < contrast(color, worst)) worst = bg;
        }
      return worst;
    };
    for (const { rect, color, contrastBg, fitted, weight } of this.lines) {
      const { label } = rect;
      const bg = contrastBg ?? worstBehind(rect, color);
      const amount = contrast(color, bg);
      const required = requiredContrast(fitted / this.typeScale + 1e-6, weight);
      this.contrast.push({ label, fg: color, bg, ratio: Number(amount.toFixed(2)), required, size: Number(fitted.toFixed(1)) });
      assert(
        amount + 1e-9 >= required,
        `Contrast too low for ${label}: ${color} on ${bg} is ${amount.toFixed(2)}:1; ${required}:1 is needed for ${f(fitted)}px ${
          weight >= 700 ? "bold" : "regular"
        } text. Adjust brand.colors, use design.background "plain", or run: screenloom palette.`,
        "E_CONTRAST"
      );
    }
  }

  /** Fail if any placed line intersects `outer` ({left, top, right, bottom}). */
  assertClear(outer, what = "the screenshot area") {
    for (const rect of this.rects)
      assert(
        !(rect.left < outer.right && rect.left + rect.width > outer.left && rect.top < outer.bottom && rect.top + rect.height > outer.top),
        `${rect.label}: text overlaps ${what}; shorten the copy or choose another template`,
        "E_LAYOUT"
      );
  }
}

module.exports = { TextSetter, measureText };
