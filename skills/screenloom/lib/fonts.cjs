// Minimal OpenType reader (cmap + name + OS/2 weight) for font checks, so missing
// glyphs ("tofu") are caught before rendering instead of in visual review.
// Supports TTF/OTF and TTC collections; cmap subtable formats 4 and 12.
const fs = require("node:fs/promises");
const path = require("node:path");

const IGNORED = /[\s\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFE00-\uFE0F\uFEFF]/u;

function tables(buf, base) {
  const count = buf.readUInt16BE(base + 4);
  const out = {};
  for (let i = 0; i < count; i++) {
    const rec = base + 12 + i * 16;
    out[buf.toString("latin1", rec, rec + 4)] = buf.readUInt32BE(rec + 8);
  }
  return out;
}

function readCmap(buf, offset, set) {
  const n = buf.readUInt16BE(offset + 2);
  for (let i = 0; i < n; i++) {
    const rec = offset + 4 + i * 8;
    const platform = buf.readUInt16BE(rec);
    if (platform !== 0 && platform !== 3) continue;
    const sub = offset + buf.readUInt32BE(rec + 4);
    const format = buf.readUInt16BE(sub);
    if (format === 4) {
      const segs = buf.readUInt16BE(sub + 6) / 2;
      const ends = sub + 14;
      const starts = ends + segs * 2 + 2;
      const deltas = starts + segs * 2;
      const ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = buf.readUInt16BE(ends + s * 2);
        const start = buf.readUInt16BE(starts + s * 2);
        const delta = buf.readUInt16BE(deltas + s * 2);
        const rangeOffset = buf.readUInt16BE(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let gid;
          if (rangeOffset === 0) gid = (c + delta) & 0xffff;
          else {
            const at = ranges + s * 2 + rangeOffset + (c - start) * 2;
            const g = at + 2 <= buf.length ? buf.readUInt16BE(at) : 0;
            gid = g ? (g + delta) & 0xffff : 0;
          }
          if (gid) set.add(c);
        }
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const at = sub + 16 + g * 12;
        const start = buf.readUInt32BE(at);
        const end = Math.min(buf.readUInt32BE(at + 4), 0x10ffff);
        const glyph = buf.readUInt32BE(at + 8);
        for (let c = start; c <= end; c++) if (glyph + (c - start)) set.add(c);
      }
    }
  }
}

function readFamilies(buf, offset) {
  const families = new Set();
  const count = buf.readUInt16BE(offset + 2);
  const strings = offset + buf.readUInt16BE(offset + 4);
  for (let i = 0; i < count; i++) {
    const rec = offset + 6 + i * 12;
    const platform = buf.readUInt16BE(rec);
    const nameId = buf.readUInt16BE(rec + 6);
    if (nameId !== 1 && nameId !== 16) continue;
    const length = buf.readUInt16BE(rec + 8);
    const start = strings + buf.readUInt16BE(rec + 10);
    const bytes = buf.subarray(start, start + length);
    let name;
    if (platform === 0 || platform === 3) {
      const swapped = Buffer.from(bytes);
      swapped.swap16();
      name = swapped.toString("utf16le");
    } else if (platform === 1) name = bytes.toString("latin1");
    if (name) families.add(name.trim());
  }
  return families;
}

/** @returns {Promise<Array<{file:string, families:Set<string>, codepoints:Set<number>, weight:number}>>} */
async function readFont(file) {
  const buf = await fs.readFile(file);
  const tag = buf.toString("latin1", 0, 4);
  const bases =
    tag === "ttcf"
      ? Array.from({ length: buf.readUInt32BE(8) }, (_, i) => buf.readUInt32BE(12 + i * 4))
      : [0];
  return bases.map((base) => {
    const t = tables(buf, base);
    const codepoints = new Set();
    if (t.cmap !== undefined) readCmap(buf, t.cmap, codepoints);
    // For a variable font this is its default weight, the only one resvg draws.
    const weight = t["OS/2"] !== undefined ? buf.readUInt16BE(t["OS/2"] + 4) : 400;
    return { file, families: t.name !== undefined ? readFamilies(buf, t.name) : new Set(), codepoints, weight };
  });
}

/**
 * Check that every character each locale will render exists in its font family.
 *
 * Also decides per-line fonts. resvg sets a whole line in one font, so in a
 * locale whose font is there for another script (e.g. Noto Naskh Arabic), a
 * Latin-only line such as the brand name would use that font's Latin glyphs.
 * When the locale's copy needs characters the base `fonts.family` lacks, a line
 * the base family fully covers is set in the base family instead.
 * @param {object} plan from loadPlan
 * @returns {Promise<{errors: string[], warnings: string[], fonts: object[],
 *   pickFamily: Record<string, (line: string) => string>}>} pickFamily has an
 *   entry only for locales that mix families.
 */
async function checkGlyphs(plan) {
  const { config, localeEntries, fontFiles, featureGraphic } = plan;
  const system = config.fonts?.loadSystemFonts === true;
  const faces = [];
  for (const file of fontFiles) {
    try {
      faces.push(...(await readFont(file)));
    } catch (error) {
      return { errors: [], warnings: [`Could not parse ${path.basename(file)} for glyph checks (${error.message}); inspect renders visually.`], fonts: [], pickFamily: {} };
    }
  }
  const errors = [];
  const warnings = [];
  const noBold = new Set();
  const pickFamily = {};
  const hex = (c) => `U+${c.toString(16).toUpperCase().padStart(4, "0")}`;
  const facesOf = (family) => faces.filter((face) => [...face.families].some((name) => name.toLowerCase() === family.toLowerCase()));
  const covers = (own, text) => [...text].every((ch) => IGNORED.test(ch) || own.some((face) => face.codepoints.has(ch.codePointAt(0))));
  const baseFamily = config.fonts?.family;
  const baseFaces = baseFamily ? facesOf(baseFamily) : [];
  for (const [localeId, locale] of localeEntries) {
    const family = locale.fontFamily ?? config.fonts?.family ?? "sans-serif";
    const strings = [config.brand.name, locale.footer ?? "", "0123456789 /", locale.appLanguageNotice ?? ""];
    for (const slide of config.slides) {
      const copy = slide.locales[localeId];
      strings.push(...copy.title, ...(copy.subtitle ?? []), copy.kicker ?? "");
    }
    if (featureGraphic) strings.push(...featureGraphic.locales[localeId].tagline);
    const own = facesOf(family);
    if (!own.length) {
      const known = [...new Set(faces.flatMap((face) => [...face.families]))].join(", ") || "none";
      (system ? warnings : errors).push(
        `${localeId}: font family "${family}" is not in fonts.files (families found: ${known}).${system ? " Relying on system fonts." : ""}`
      );
      continue;
    }
    if (!own.some((face) => face.weight >= 600)) noBold.add(family);
    const missing = new Map();
    for (const text of strings)
      for (const ch of text) {
        if (IGNORED.test(ch)) continue;
        const cp = ch.codePointAt(0);
        if (own.some((face) => face.codepoints.has(cp))) continue;
        const fallback = faces.find((face) => face.codepoints.has(cp));
        missing.set(ch, fallback ? path.basename(fallback.file) : null);
      }
    if (own.length && baseFaces.length && family.toLowerCase() !== baseFamily.toLowerCase() && !strings.every((s) => covers(baseFaces, s)))
      pickFamily[localeId] = (line) => (covers(baseFaces, line) ? baseFamily : family);
    for (const [ch, fallback] of missing) {
      const what = `${localeId}: "${ch}" (${hex(ch.codePointAt(0))}) is missing from "${family}"`;
      if (fallback) warnings.push(`${what}; it will fall back to ${fallback}.`);
      else (system ? warnings : errors).push(`${what} and every other supplied font${system ? "; a system font may cover it" : ""}.`);
    }
  }
  for (const family of noBold)
    warnings.push(
      `"${family}" has no bold file in fonts.files, so headlines render at regular weight. Add a static Bold file (a variable font only renders at its default weight).`
    );
  const fonts = faces.map((face) => ({
    file: path.basename(face.file),
    families: [...face.families],
    glyphs: face.codepoints.size,
    weight: face.weight,
  }));
  return { errors, warnings, fonts, pickFamily };
}

module.exports = { readFont, checkGlyphs };
