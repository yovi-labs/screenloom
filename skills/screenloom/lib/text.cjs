// Typesetting with real glyph metrics: fit each line to its column, enforce
// minimum sizes, canvas bounds and measured WCAG contrast, and record it all.
const { assert, xml, f, singleLine } = require("./util.cjs");
const { contrast, requiredContrast } = require("./color.cjs");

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
   * @param {string} o.background default contrast background
   */
  constructor(o) {
    Object.assign(this, o);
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
    const { label, color, contrastBg = this.background, desired, min, maxWidth, weight, x, y, anchor, letterSpacing = 0 } = opts;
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

    const amount = contrast(color, contrastBg);
    const required = requiredContrast(fitted, weight);
    this.contrast.push({ label, fg: color, bg: contrastBg, ratio: Number(amount.toFixed(2)), required, size: Number(fitted.toFixed(1)) });
    assert(
      amount + 1e-9 >= required,
      `Contrast too low for ${label}: ${color} on ${contrastBg} is ${amount.toFixed(2)}:1; ${required}:1 is needed for ${f(fitted)}px ${
        weight >= 700 ? "bold" : "regular"
      } text. Adjust brand.colors or run: screenloom palette.`,
      "E_CONTRAST"
    );
    this.sizes.push({ label, size: Number(fitted.toFixed(2)) });

    const top = y + box.top;
    const bottom = top + box.height;
    assert(top >= 0 && bottom <= this.height, `${label}: text leaves the canvas; choose another template or shorten the copy`, "E_LAYOUT");
    const left = anchor === "middle" ? x - box.width / 2 : anchor === "end" ? x - box.width : x;
    assert(left >= 0 && left + box.width <= this.width, `${label}: text leaves the canvas horizontally; shorten the copy`, "E_LAYOUT");
    this.rects.push({ label, left, top, width: box.width, height: box.height });

    const spacing = letterSpacing ? ` letter-spacing="${f(letterSpacing)}"` : "";
    return {
      svg: `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-family="${xml(family)}" font-size="${f(
        fitted
      )}" font-weight="${weight}" fill="${color}"${spacing}>${xml(text)}</text>`,
      size: fitted,
      width: box.width,
    };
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
