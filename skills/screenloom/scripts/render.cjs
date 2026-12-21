#!/usr/bin/env node
// Vector compositions around authentic local captures; no UI repainting.
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const TEMPLATES = ["classic", "spotlight", "split", "minimal"];
const THEMES = ["dark", "light"];
const BACKGROUNDS = ["rings", "grid", "glow", "plain"];
const DEVICES = ["frame", "bare", "outline"];
const ALIGNS = ["start", "center"];
const NOTICES = ["pill", "line"];
const TEMPLATE_DEFAULTS = {
  classic: { theme: "dark", background: "rings", device: "frame" },
  spotlight: { theme: "dark", background: "glow", device: "frame" },
  split: { theme: "dark", background: "grid", device: "frame" },
  minimal: { theme: "light", background: "plain", device: "bare" },
};
const HEX = /^#[a-f0-9]{6}$/i;
const LOCALE_ID = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;
const SLIDE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCK_NAME = ".screenloom.lock";
const STAGING_PREFIX = ".screenloom-tmp-";
const EXPORT_NAME = /^[a-z0-9-]+-\d{2}-[a-z0-9-]+\.png$/i;
const PREVIEW_NAME = /^preview-[a-z0-9-]+\.png$/i;

const xml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[
        c
      ])
  );
const digest = (bytes) =>
  crypto.createHash("sha256").update(bytes).digest("hex");
const canonical = (file) =>
  process.platform === "win32"
    ? path.resolve(file).toLowerCase()
    : path.resolve(file);
const language = (locale) => locale.split("-")[0].toLowerCase();
const f = (n) => Number(Number(n).toFixed(2));
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}
function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
  );
}
function mix(a, b, t) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}
function luminance(hex) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function lines(value, max, label, required = false) {
  const result = value === undefined ? [] : value;
  assert(
    Array.isArray(result) &&
      result.length <= max &&
      (!required || result.length > 0),
    `${label}: expected ${required ? "one to " : "up to "}${max} lines`
  );
  result.forEach((line) =>
    assert(
      typeof line === "string" && line.trim() && !/[\r\n]/.test(line),
      `${label}: use nonempty separate text lines`
    )
  );
  return result;
}
function packages(toolDirectory) {
  const search = [
    toolDirectory && path.resolve(toolDirectory),
    process.cwd(),
    __dirname,
  ].filter(Boolean);
  let sharp;
  let Resvg;
  try {
    sharp = require(require.resolve("sharp", { paths: search }));
  } catch (error) {
    throw new Error(
      `Cannot load sharp from ${search.join(", ")} (${error.message}). Install the pinned packages (npm ci) or pass --tools pointing to a directory with node_modules.`
    );
  }
  try {
    ({ Resvg } = require(require.resolve("@resvg/resvg-js", {
      paths: search,
    })));
  } catch (error) {
    throw new Error(
      `Cannot load @resvg/resvg-js from ${search.join(", ")} (${error.message}). Install the pinned packages (npm ci) or pass --tools pointing to a directory with node_modules.`
    );
  }
  return { sharp, Resvg };
}

function validateDesign(design, label) {
  if (design === undefined) return;
  assert(
    design && typeof design === "object" && !Array.isArray(design),
    `${label}: design must be an object`
  );
  const allowed = ["template", "theme", "background", "device", "align", "notice"];
  for (const key of Object.keys(design))
    assert(
      allowed.includes(key),
      `${label}: unknown design option "${key}" (use ${allowed.join(", ")})`
    );
  if (design.template !== undefined)
    assert(
      TEMPLATES.includes(design.template),
      `${label}: design.template must be one of ${TEMPLATES.join(", ")}`
    );
  if (design.theme !== undefined)
    assert(
      THEMES.includes(design.theme),
      `${label}: design.theme must be dark or light`
    );
  if (design.background !== undefined)
    assert(
      BACKGROUNDS.includes(design.background),
      `${label}: design.background must be one of ${BACKGROUNDS.join(", ")}`
    );
  if (design.device !== undefined)
    assert(
      DEVICES.includes(design.device),
      `${label}: design.device must be one of ${DEVICES.join(", ")}`
    );
  if (design.align !== undefined)
    assert(
      ALIGNS.includes(design.align),
      `${label}: design.align must be start or center`
    );
  if (design.notice !== undefined)
    assert(
      NOTICES.includes(design.notice),
      `${label}: design.notice must be pill or line`
    );
}
function resolveDesign(rootDesign, slideDesign) {
  const merged = { ...(rootDesign ?? {}), ...(slideDesign ?? {}) };
  const template = merged.template ?? "classic";
  const defaults = TEMPLATE_DEFAULTS[template];
  return {
    template,
    theme: merged.theme ?? defaults.theme,
    background: merged.background ?? defaults.background,
    device: merged.device ?? defaults.device,
    align: merged.align ?? "start",
    notice: merged.notice ?? "pill",
  };
}
function resolveColors(raw, theme) {
  const dark = theme === "dark";
  const background = raw.background;
  const ink = raw.ink;
  const accent = raw.accent;
  const frame =
    raw.frame ?? (dark ? mix(background, "#070B10", 0.72) : mix(ink, "#070B10", 0.72));
  const colors = {
    background,
    ink,
    muted: raw.muted,
    accent,
    frame,
    frameBorder: raw.frameBorder ?? mix(frame, ink, dark ? 0.3 : 0.22),
    frameInk: raw.frameInk ?? mix(frame, "#000000", 0.58),
    frameShine: raw.frameShine ?? mix(frame, ink, 0.24),
    shadow: raw.shadow ?? "#000000",
    accentSoft:
      raw.accentSoft ??
      (dark ? mix(background, "#000000", 0.3) : mix(background, "#FFFFFF", 0.45)),
    divider: raw.divider ?? mix(background, ink, 0.15),
  };
  for (const [key, value] of Object.entries(colors))
    assert(HEX.test(value), `Use a six-digit hex color for ${key}`);
  return colors;
}
function validateColors(raw, label) {
  assert(
    raw && typeof raw === "object" && !Array.isArray(raw),
    `${label}: colors must be an object with background, ink, muted and accent six-digit hex values`
  );
  for (const key of ["background", "ink", "muted", "accent"])
    assert(
      typeof raw[key] === "string" && HEX.test(raw[key]),
      `${label}.${key} is required as a six-digit hex value (extract the app palette with scripts/palette.cjs)`
    );
  for (const [key, value] of Object.entries(raw))
    assert(HEX.test(value), `${label}.${key}: use a six-digit hex color`);
}

function measureText(text, family, size, weight, letterSpacing, fontOptions, Resvg) {
  const spacing = letterSpacing
    ? ` letter-spacing="${f(letterSpacing)}"`
    : "";
  const sample = `<svg xmlns="http://www.w3.org/2000/svg" width="24000" height="2000"><text x="2000" y="1000" font-family="${xml(
    family
  )}" font-size="${f(size)}" font-weight="${weight}"${spacing}>${xml(
    text
  )}</text></svg>`;
  const box = new Resvg(sample, { font: fontOptions }).getBBox();
  return {
    width: box.width,
    height: box.height,
    top: box.y - 1000,
    left: box.x - 2000,
  };
}
function backgroundLayers(design, colors, width, height, sx, sy) {
  const defs = [];
  let body = `<rect width="${width}" height="${height}" fill="${colors.background}"/>`;
  const glow = (id, opacity, cy = "64%", r = "58%") =>
    `<radialGradient id="${id}" cx="50%" cy="${cy}" r="${r}"><stop offset="0" stop-color="${colors.accent}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${colors.accent}" stop-opacity="0"/></radialGradient>`;
  if (design.background === "rings") {
    defs.push(glow("glow", 0.1));
    body += `<rect width="${width}" height="${height}" fill="url(#glow)"/>`;
    body += `<g opacity=".13" fill="none" stroke="${colors.accent}" stroke-width="${f(
      2 * sx
    )}">${[650, 705, 760]
      .map(
        (radius) =>
          `<circle cx="${f(1100 * sx)}" cy="${f(1580 * sy)}" r="${f(radius * sx)}"/>`
      )
      .join("")}</g>`;
  } else if (design.background === "glow") {
    defs.push(glow("glow", 0.2));
    body += `<rect width="${width}" height="${height}" fill="url(#glow)"/>`;
    body += `<circle cx="${f(width * 0.14)}" cy="${f(
      height * 0.16
    )}" r="${f(height * 0.2)}" fill="${colors.accent}" opacity=".05"/>`;
  } else if (design.background === "grid") {
    defs.push(
      `<pattern id="grid" width="${f(90 * sx)}" height="${f(
        90 * sy
      )}" patternUnits="userSpaceOnUse"><path d="M ${f(90 * sx)} 0 L 0 0 0 ${f(
        90 * sy
      )}" fill="none" stroke="${colors.ink}" stroke-opacity=".07" stroke-width="${f(
        1.5 * sx
      )}"/></pattern>`
    );
    defs.push(glow("glowGrid", 0.12, "70%", "55%"));
    body += `<rect width="${width}" height="${height}" fill="url(#grid)"/>`;
    body += `<rect width="${width}" height="${height}" fill="url(#glowGrid)"/>`;
  }
  return { defs: defs.join(""), body };
}
function deviceLayers(design, colors, geom, imageBase64, sx, sy, ts) {
  const { screenX, screenY, screenW, screenH } = geom;
  const pad = design.device === "frame" ? 18 * ts : design.device === "outline" ? 6 * ts : 0;
  const outerR = design.device === "frame" ? 56 * ts : design.device === "outline" ? 40 * ts : 30 * ts;
  const screenR = design.device === "frame" ? 36 * ts : design.device === "outline" ? 34 * ts : 26 * ts;
  const defs = `<clipPath id="screen"><rect x="${f(screenX)}" y="${f(screenY)}" width="${f(
    screenW
  )}" height="${f(screenH)}" rx="${f(screenR)}"/></clipPath>`;
  let body = "";
  if (design.device === "frame") {
    const bezel = `<linearGradient id="bezel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${mix(
      colors.frame,
      colors.ink,
      0.1
    )}"/><stop offset=".5" stop-color="${colors.frame}"/><stop offset="1" stop-color="${mix(
      colors.frame,
      "#000000",
      0.25
    )}"/></linearGradient>`;
    body += `<rect x="${f(screenX - pad)}" y="${f(screenY - pad)}" width="${f(
      screenW + 2 * pad
    )}" height="${f(
      screenH + 2 * pad
    )}" rx="${f(outerR)}" fill="url(#bezel)" stroke="${
      colors.frameBorder
    }" stroke-width="${f(2 * sx)}" filter="url(#shadow)"/>`;
    body =
      `<defs>${bezel}</defs>` +
      body +
      `<g clip-path="url(#screen)"><image x="${f(screenX)}" y="${f(
        screenY
      )}" width="${f(screenW)}" height="${f(
        screenH
      )}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${imageBase64}"/></g>` +
      `<rect x="${f(screenX)}" y="${f(screenY)}" width="${f(
        screenW
      )}" height="${f(screenH)}" rx="${f(
        screenR
      )}" fill="none" stroke="${colors.frameInk}" stroke-width="${f(2 * sx)}"/>`;
    if (screenH > screenW)
      body += `<path d="M${f(screenX + screenW / 2 - 55 * sx)} ${f(
        screenY - 12 * sx
      )}H${f(screenX + screenW / 2 + 55 * sx)}" stroke="${
        colors.frameShine
      }" stroke-width="${f(4 * sx)}" stroke-linecap="round"/>`;
  } else if (design.device === "outline") {
    body += `<rect x="${f(screenX - pad)}" y="${f(screenY - pad)}" width="${f(
      screenW + 2 * pad
    )}" height="${f(
      screenH + 2 * pad
    )}" rx="${f(outerR)}" fill="none" stroke="${
      colors.accent
    }" stroke-width="${f(3 * ts)}" opacity=".85"/>` +
      `<g clip-path="url(#screen)"><image x="${f(screenX)}" y="${f(
        screenY
      )}" width="${f(screenW)}" height="${f(
        screenH
      )}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${imageBase64}"/></g>`;
  } else {
    body += `<rect x="${f(screenX)}" y="${f(screenY)}" width="${f(
      screenW
    )}" height="${f(
      screenH
    )}" rx="${f(outerR)}" fill="${colors.background}" filter="url(#shadow)"/>` +
      `<g clip-path="url(#screen)"><image x="${f(screenX)}" y="${f(
        screenY
      )}" width="${f(screenW)}" height="${f(
        screenH
      )}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${imageBase64}"/></g>` +
      `<rect x="${f(screenX)}" y="${f(screenY)}" width="${f(
        screenW
      )}" height="${f(screenH)}" rx="${f(outerR)}" fill="none" stroke="${mix(
        colors.ink,
        colors.background,
        0.55
      )}" stroke-opacity=".38" stroke-width="${f(1.5 * sx)}"/>`;
  }
  return { defs, body, pad };
}

async function listManaged(dir) {
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (entry.name === LOCK_NAME || entry.name.startsWith(STAGING_PREFIX))
      continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const name of await fs.readdir(full)) {
        if (EXPORT_NAME.test(name)) found.push(`${entry.name}/${name}`);
      }
    } else if (
      entry.name === "manifest.json" ||
      PREVIEW_NAME.test(entry.name)
    ) {
      found.push(entry.name);
    }
  }
  return found;
}
async function removeEmptyDirs(output, relatives) {
  const dirs = new Set(relatives.map((rel) => path.dirname(path.join(output, rel))));
  for (const dir of dirs) {
    if (path.resolve(dir) === output) continue;
    try {
      if (!(await fs.readdir(dir)).length) await fs.rmdir(dir);
    } catch {
      // Keep non-empty or already-removed directories.
    }
  }
}

async function renderConfig({
  configPath,
  outDirectory,
  toolDirectory,
  overwrite = false,
  prune = false,
}) {
  const { sharp, Resvg } = packages(toolDirectory);
  const configFile = path.resolve(configPath);
  let config;
  try {
    config = JSON.parse(await fs.readFile(configFile, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read config ${configFile}: ${error.message}`);
  }
  assert(config && typeof config === "object" && !Array.isArray(config), "Config must be a JSON object");
  const base = path.dirname(configFile);
  const output = path.resolve(outDirectory);
  const sourceFiles = new Set([canonical(configFile)]);
  const sourcePaths = [configFile];
  const localFile = (relative) => {
    assert(
      typeof relative === "string" &&
        relative &&
        !/^[a-z]+:\/\//i.test(relative),
      "Assets must be local file paths"
    );
    const file = path.resolve(base, relative);
    const key = canonical(file);
    if (!sourceFiles.has(key)) {
      sourceFiles.add(key);
      sourcePaths.push(file);
    }
    return file;
  };

  const width = config.canvas?.width ?? 1080;
  const height = config.canvas?.height ?? 1920;
  assert(
    Number.isInteger(width) &&
      Number.isInteger(height) &&
      width >= 320 &&
      height >= 480 &&
      width <= 8192 &&
      height <= 8192 &&
      height > width,
    "This template needs a portrait canvas between 320 and 8192 pixels per side, with height greater than width"
  );
  assert(
    config.brand &&
      typeof config.brand.name === "string" &&
      config.brand.name.trim(),
    "brand.name is required"
  );
  validateColors(config.brand.colors, "brand.colors");
  if (config.brand.paletteSource !== undefined) {
    const source = config.brand.paletteSource;
    assert(
      typeof source === "string" ||
        (Array.isArray(source) && source.every((item) => typeof item === "string")),
      "brand.paletteSource must be a string or an array of strings"
    );
  }
  validateDesign(config.design, "design");
  assert(
    Array.isArray(config.slides) &&
      config.slides.length > 0 &&
      config.slides.length <= 20,
    "Provide an ordered slides array (1–20 cards; check store limits separately)"
  );
  const localeEntries = Object.entries(config.locales ?? {});
  assert(localeEntries.length > 0, "Provide at least one locale");
  assert(
    localeEntries.length <= 40,
    "Provide at most 40 locales per run (split large sets into separate configs)"
  );
  assert(
    new Set(localeEntries.map(([id]) => id.toLowerCase())).size ===
      localeEntries.length,
    "Locale IDs must be distinct on case-insensitive filesystems"
  );
  assert(
    new Set(config.slides.map((slide) => slide?.id)).size === config.slides.length,
    "Slide IDs must be unique"
  );
  for (const [id, locale] of localeEntries) {
    assert(LOCALE_ID.test(id), `Unsafe locale ID: ${id}`);
    assert(locale && typeof locale === "object", `Locale ${id}: expected an object`);
    assert(
      ["ltr", "rtl"].includes(locale.direction ?? "ltr"),
      `Invalid direction for ${id}`
    );
    assert(
      typeof locale.footer === "string" && locale.footer.trim() && !/[\r\n]/.test(locale.footer),
      `${id}: supply a single-line localized footer`
    );
    if (locale.appLanguageNotice !== undefined)
      assert(
        typeof locale.appLanguageNotice === "string" &&
          locale.appLanguageNotice.trim() &&
          !/[\r\n]/.test(locale.appLanguageNotice),
        `${id}: appLanguageNotice must be a single text line`
      );
    if (locale.fontFamily !== undefined)
      assert(
        typeof locale.fontFamily === "string" && locale.fontFamily.trim(),
        `${id}: fontFamily must be a nonempty string`
      );
  }
  for (const [index, slide] of config.slides.entries()) {
    assert(slide && typeof slide === "object", `Slide ${index + 1}: expected an object`);
    assert(
      typeof slide.id === "string" && SLIDE_ID.test(slide.id),
      `Unsafe slide ID: ${slide?.id}`
    );
    assert(slide.locales && typeof slide.locales === "object", `${slide.id}: locales map is required`);
    if (slide.colors !== undefined) validateColors(slide.colors, `${slide.id}.colors`);
    validateDesign(slide.design, `${slide.id}.design`);
    if (slide.logo !== undefined) localFile(slide.logo);
    for (const [localeId, locale] of localeEntries) {
      const copy = slide.locales[localeId];
      assert(copy && typeof copy === "object", `Missing ${localeId} copy for ${slide.id}`);
      assert(
        typeof copy.uiLocale === "string" && LOCALE_ID.test(copy.uiLocale),
        `${slide.id}/${localeId}: uiLocale is required`
      );
      const mismatchedLanguage = language(copy.uiLocale) !== language(localeId);
      assert(
        !mismatchedLanguage || locale.appLanguageNotice,
        `${slide.id}/${localeId}: disclose the actual available app languages with appLanguageNotice`
      );
      lines(copy.title, 2, `${slide.id}/${localeId} title`, true);
      lines(copy.subtitle, 2, `${slide.id}/${localeId} subtitle`);
      if (copy.kicker !== undefined)
        assert(
          typeof copy.kicker === "string" &&
            copy.kicker.trim() &&
            !/[\r\n]/.test(copy.kicker),
          `${slide.id}/${localeId}: kicker must be a single text line`
        );
    }
  }

  const fontInput = config.fonts?.files ?? [];
  assert(Array.isArray(fontInput), "fonts.files must be an array");
  const fontFiles = fontInput.map(localFile);
  assert(
    fontFiles.length > 0 || config.fonts?.loadSystemFonts === true,
    "Provide real font files or explicitly enable loadSystemFonts"
  );
  const logoInputs = [
    ...new Set(
      [config.brand.logo, ...config.slides.map((slide) => slide.logo)].filter(Boolean)
    ),
  ];
  const logoFiles = logoInputs.map(localFile);
  await Promise.all([...fontFiles, ...logoFiles].map((file) => fs.access(file)));
  const fontOptions = {
    fontFiles,
    loadSystemFonts: config.fonts?.loadSystemFonts === true,
    defaultFontFamily: config.fonts?.family ?? "sans-serif",
  };
  const logoByRaw = new Map();
  for (let i = 0; i < logoInputs.length; i++) {
    const file = logoFiles[i];
    const bytes = await fs.readFile(file);
    const rendered = /\.svg$/i.test(file)
      ? new Resvg(bytes, { font: fontOptions }).render().asPng()
      : bytes;
    logoByRaw.set(
      logoInputs[i],
      (
        await sharp(rendered)
          .rotate()
          .resize(160, 160, { fit: "inside" })
          .png()
          .toBuffer()
      ).toString("base64")
    );
  }
  const logo = config.brand.logo ? logoByRaw.get(config.brand.logo) : null;

  // Resolve every referenced path before snapshotting inode identities.
  for (const slide of config.slides)
    for (const [localeId] of localeEntries)
      localFile(slide.locales[localeId].capture);
  const sourceStats = [];
  for (const file of sourcePaths) {
    try {
      const stat = await fs.stat(file);
      sourceStats.push({ path: file, dev: stat.dev, ino: stat.ino });
    } catch {
      // Missing sources already fail earlier; skip identity checks for them.
    }
  }

  let createdOutput = false;
  try {
    await fs.access(output);
  } catch {
    createdOutput = true;
  }
  try {
    await fs.mkdir(output, { recursive: true });
  } catch (error) {
    throw new Error(`Cannot create output directory ${output}: ${error.message}`);
  }
  const lockPath = path.join(output, LOCK_NAME);
  let lock = null;
  try {
    lock = await fs.open(lockPath, "wx");
    await lock.writeFile(
      JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })
    );
    await lock.close();
    lock = null;
  } catch (error) {
    if (lock) await lock.close().catch(() => {});
    if (error.code !== "EEXIST") await fs.rm(lockPath, { force: true }).catch(() => {});
    if (error.code === "EEXIST") {
      let holder = "";
      try {
        holder = await fs.readFile(lockPath, "utf8");
      } catch {
        // An unreadable lock still blocks the directory.
      }
      throw new Error(
        `Output is locked by another render (${lockPath}${
          holder ? `: ${holder.replace(/\s+/g, " ").trim()}` : ""
        }). Wait for that run to finish, or delete the lock file if it crashed.`
      );
    }
    throw new Error(`Cannot lock output directory ${output}: ${error.message}`);
  }

  let staging = null;
  try {
    const visible = (await fs.readdir(output)).filter((name) => name !== LOCK_NAME);
    for (const name of visible)
      if (name.startsWith(STAGING_PREFIX))
        await fs.rm(path.join(output, name), { recursive: true, force: true });
    const remaining = visible.filter((name) => !name.startsWith(STAGING_PREFIX));
    assert(
      !remaining.length || overwrite,
      "Output is nonempty. Choose a new directory or explicitly pass --overwrite for your own exports."
    );
    staging = await fs.mkdtemp(path.join(output, `${STAGING_PREFIX}`));

    const manifest = {
      generatedAt: new Date().toISOString(),
      dimensions: [width, height],
      sourceVersion: config.sourceVersion ?? null,
      captureNotes: config.captureNotes ?? null,
      paletteSource: config.brand.paletteSource ?? null,
      captureOrientationNormalized: true,
      languages: {},
    };
    const planned = new Set();
    const sx = width / 1080;
    const sy = height / 1920;
    const typeScale = Math.min(sx, sy);

    for (const [localeId, locale] of localeEntries) {
      const rtl = locale.direction === "rtl";
      const family = locale.fontFamily ?? config.fonts?.family ?? "sans-serif";
      const records = [];
      const previewTiles = [];
      for (const [index, slide] of config.slides.entries()) {
        const copy = slide.locales[localeId];
        const activeLogo = slide.logo ? logoByRaw.get(slide.logo) : logo;
        const design = resolveDesign(config.design, slide.design);
        const colors = resolveColors(
          { ...config.brand.colors, ...(slide.colors ?? {}) },
          design.theme
        );
        const contrastReport = [];
        const typeSizes = [];
        const textRects = [];

        const sourceFile = localFile(copy.capture);
        const raw = await fs.readFile(sourceFile);
        const normalized = await sharp(raw).rotate().png().toBuffer();
        const source = await sharp(normalized).metadata();
        const crop = copy.crop ?? slide.crop ?? {
          left: 0,
          top: 0,
          width: source.width,
          height: source.height,
        };
        assert(
          ["left", "top", "width", "height"].every((key) =>
            Number.isInteger(crop[key])
          ) &&
            crop.left >= 0 &&
            crop.top >= 0 &&
            crop.width > 0 &&
            crop.height > 0 &&
            crop.left + crop.width <= source.width &&
            crop.top + crop.height <= source.height,
          `Crop outside capture bounds: ${slide.id}/${localeId}`
        );
        const capture = (
          await sharp(normalized).extract(crop).png().toBuffer()
        ).toString("base64");
        const ratio = crop.width / crop.height;

        // ----- text primitives -----
        const addText = (text, opts) => {
          if (!text) return null;
          const {
            label,
            color,
            contrastBg = colors.background,
            desired,
            min,
            maxWidth,
            weight,
            x,
            y,
            anchor,
            letterSpacing = 0,
          } = opts;
          assert(
            typeof text === "string" && text.trim() && !/[\r\n]/.test(text),
            `${label}: expected a single text line`
          );
          const size = desired * typeScale;
          let box = measureText(text, family, size, weight, letterSpacing, fontOptions, Resvg);
          assert(
            box.width > 0 && box.height > 0,
            `${label}: no visible glyphs; check that the font covers this script`
          );
          let fitted = Math.min(size, (size * maxWidth) / box.width);
          assert(
            fitted >= min * typeScale - 1e-6,
            `${label}: text is too long for a readable line; shorten the copy`
          );
          if (fitted < size)
            box = measureText(text, family, fitted, weight, letterSpacing, fontOptions, Resvg);
          assert(
            box.width <= maxWidth + 0.75,
            `${label}: text does not fit the available width`
          );
          const amount = contrast(color, contrastBg);
          const large = fitted >= 24 || (fitted >= 18.66 && weight >= 700);
          const required = large ? 3 : 4.5;
          contrastReport.push({
            label,
            fg: color,
            bg: contrastBg,
            ratio: Number(amount.toFixed(2)),
            required,
            size: Number(fitted.toFixed(1)),
          });
          assert(
            amount + 1e-9 >= required,
            `Contrast too low for ${label}: ${color} on ${contrastBg} is ${amount.toFixed(
              2
            )}:1; ${required}:1 is needed for ${f(fitted)}px ${
              weight >= 700 ? "bold" : "regular"
            } text. Adjust brand.colors or run scripts/palette.cjs.`
          );
          typeSizes.push({ label, size: Number(fitted.toFixed(2)) });
          const top = y + box.top;
          const bottom = top + box.height;
          assert(
            top >= 0 && bottom <= height,
            `${label}: text leaves the canvas; choose another template or shorten the copy`
          );
          const left =
            anchor === "middle" ? x - box.width / 2 : anchor === "end" ? x - box.width : x;
          assert(
            left >= 0 && left + box.width <= width,
            `${label}: text leaves the canvas horizontally; shorten the copy`
          );
          textRects.push({ label, left, top, width: box.width, height: box.height });
          const spacing = letterSpacing
            ? ` letter-spacing="${f(letterSpacing)}"`
            : "";
          return {
            svg: `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-family="${xml(
              family
            )}" font-size="${f(fitted)}" font-weight="${weight}" fill="${color}"${spacing}>${xml(
              text
            )}</text>`,
            size: fitted,
            width: box.width,
          };
        };
        const hasNotice = language(copy.uiLocale) !== language(localeId);
        const align = design.align;
        const alignment = (dir) => {
          if (align === "center") return { x: width / 2, anchor: "middle" };
          return dir === "rtl"
            ? { x: 1000 * sx, anchor: "end" }
            : { x: 80 * sx, anchor: "start" };
        };
        const textArea = alignment(rtl ? "rtl" : "ltr");
        const maxTextWidth = 920 * sx;
        const { x: tx, anchor: textAnchor } = textArea;

        // ----- shared chrome -----
        const brandX = (activeLogo ? 173 : 80) * sx;
        const brandY = 105 * sy;
        const dividerY = 150 * sy;
        const footerSize = 20;
        const footerY = height - 32 * typeScale;
        const footerTop = footerY - footerSize * typeScale;
        const noticeSize = 22;
        const pillH = 52 * typeScale;
        const pillGap = 14 * typeScale;
        const pillBottom = footerTop - pillGap;
        const pillTop = pillBottom - pillH;
        const noticeTextY = pillTop + pillH / 2 + 8 * typeScale;
        const contentBottom = hasNotice
          ? design.notice === "line"
            ? footerTop - 60 * typeScale
            : pillTop - 18 * typeScale
          : footerTop - 16 * typeScale;
        const devicePad =
          (design.device === "frame" ? 18 : design.device === "outline" ? 6 : 0) *
          typeScale;

        let chrome = activeLogo
          ? `<image x="${f(72 * sx)}" y="${f(54 * sy)}" width="${f(
              78 * typeScale
            )}" height="${f(78 * typeScale)}" xlink:href="data:image/png;base64,${activeLogo}"/>`
          : "";
        const brandLine = addText(config.brand.name, {
          label: "brand",
          color: colors.ink,
          desired: 39,
          min: 24,
          maxWidth: 650 * sx,
          weight: 700,
          x: brandX,
          y: brandY,
          anchor: "start",
        });
        if (brandLine) chrome += brandLine.svg;
        const sequence = addText(
          `${String(index + 1).padStart(2, "0")} / ${String(config.slides.length).padStart(2, "0")}`,
          {
            label: "sequence",
            color: colors.muted,
            desired: 25,
            min: 20,
            maxWidth: 150 * sx,
            weight: 400,
            x: 1000 * sx,
            y: 104 * sy,
            anchor: "end",
          }
        );
        if (sequence) chrome += sequence.svg;
        chrome += `<path d="M${f(80 * sx)} ${f(dividerY)}H${f(
          1000 * sx
        )}" stroke="${colors.divider}" stroke-width="${f(1.5 * sx)}"/>`;

        // ----- copy -----
        const kickerLetterSpacing = rtl ? 0 : 1.2 * typeScale;
        const textSvg = [];
        let lastTitleBaseline = 0;
        let lastTitleSize = 0;
        let lastSubtitleBaseline = 0;
        let screenTop = 0;
        let boxHeight = 0;
        let kickerY = 0;

        const emitTitle = (baseY, size, leading, gap) => {
          let y = baseY;
          let perLine = size * typeScale;
          copy.title.forEach((line, i) => {
            if (i > 0) y += perLine * leading;
            const placed = addText(line, {
              label: `title-${i + 1}`,
              color: i ? colors.accent : colors.ink,
              desired: size,
              min: 64,
              maxWidth: maxTextWidth,
              weight: 700,
              x: tx,
              y,
              anchor: textAnchor,
            });
            textSvg.push(placed.svg);
            perLine = placed.size;
            lastTitleBaseline = y;
            lastTitleSize = placed.size;
          });
          return y + (gap ?? 0);
        };
        const emitSubtitle = (baseY, size, gap) => {
          let y = baseY;
          let perLine = size * typeScale;
          copy.subtitle.forEach((line, i) => {
            const placed = addText(line, {
              label: `subtitle-${i + 1}`,
              color: colors.muted,
              desired: size,
              min: 26,
              maxWidth: maxTextWidth,
              weight: 400,
              x: tx,
              y,
              anchor: textAnchor,
            });
            textSvg.push(placed.svg);
            lastSubtitleBaseline = y;
            perLine = placed.size;
            y += perLine * gap;
          });
        };

        if (design.template === "spotlight") {
          kickerY = 190 * sy;
          if (copy.kicker) {
            const placed = addText(copy.kicker, {
              label: "kicker",
              color: colors.accent,
              desired: rtl ? 30 : 26,
              min: 20,
              maxWidth: maxTextWidth,
              weight: 700,
              x: tx,
              y: kickerY,
              anchor: textAnchor,
              letterSpacing: kickerLetterSpacing,
            });
            textSvg.push(placed.svg);
          }
          emitTitle(270 * sy, rtl ? 78 : 70, rtl ? 1.24 : 1.12, 0);
          emitSubtitle(lastTitleBaseline + 58 * typeScale, rtl ? 33 : 31, 1.3);
          screenTop = Math.max(
            430 * sy,
            (copy.subtitle.length ? lastSubtitleBaseline : lastTitleBaseline) + 50 * typeScale
          );
          boxHeight = contentBottom - devicePad - screenTop;
        } else if (design.template === "split") {
          const titleSize = rtl ? 84 : 78;
          const subtitleSize = rtl ? 34 : 33;
          const subtitleLead = subtitleSize * 1.3 * typeScale;
          const titleLead = titleSize * (rtl ? 1.24 : 1.14) * typeScale;
          let bottom = hasNotice
            ? design.notice === "line"
              ? footerTop - 66 * typeScale
              : pillTop - 26 * typeScale
            : footerTop - 40 * typeScale;
          if (copy.subtitle.length) {
            lastSubtitleBaseline = bottom;
            const firstSub = bottom - (copy.subtitle.length - 1) * subtitleLead;
            bottom = firstSub - 54 * typeScale;
          } else {
            bottom -= 6 * typeScale;
          }
          lastTitleBaseline = bottom;
          const firstTitle = bottom - (copy.title.length - 1) * titleLead;
          kickerY = firstTitle - 76 * typeScale;
          if (copy.kicker) {
            const placed = addText(copy.kicker, {
              label: "kicker",
              color: colors.accent,
              desired: rtl ? 30 : 26,
              min: 20,
              maxWidth: maxTextWidth,
              weight: 700,
              x: tx,
              y: kickerY,
              anchor: textAnchor,
              letterSpacing: kickerLetterSpacing,
            });
            textSvg.push(placed.svg);
          }
          emitTitle(firstTitle, titleSize, rtl ? 1.24 : 1.14, 0);
          if (copy.subtitle.length)
            emitSubtitle(lastTitleBaseline + 54 * typeScale, subtitleSize, 1.3);
          screenTop = 156 * sy;
          boxHeight = Math.min(
            1400 * typeScale,
            kickerY - 64 * typeScale - devicePad - screenTop
          );
        } else {
          // classic and minimal share geometry; minimal differs by defaults and treatment.
          kickerY = 196 * sy;
          if (copy.kicker) {
            const placed = addText(copy.kicker, {
              label: "kicker",
              color: colors.accent,
              desired: rtl ? 30 : 26,
              min: 20,
              maxWidth: maxTextWidth,
              weight: 700,
              x: tx,
              y: kickerY,
              anchor: textAnchor,
              letterSpacing: kickerLetterSpacing,
            });
            textSvg.push(placed.svg);
          }
          emitTitle(312 * sy, rtl ? 100 : 94, rtl ? 1.24 : 1.14, 0);
          emitSubtitle(lastTitleBaseline + 62 * typeScale, rtl ? 34 : 33, 1.3);
          screenTop = Math.max(
            590 * sy,
            (copy.subtitle.length ? lastSubtitleBaseline : lastTitleBaseline) +
              56 * typeScale
          );
          boxHeight = contentBottom - devicePad - screenTop;
        }

        assert(
          boxHeight >= 240 * typeScale,
          `${slide.id}/${localeId}: not enough vertical room for the screenshot (${design.template}); shorten the copy or use fewer lines`
        );
        const boxWidth = Math.min(800 * sx, boxHeight * ratio);
        const screenW = boxWidth;
        const screenH = screenW / ratio;
        const screenX = (width - screenW) / 2;
        const screenY = screenTop;
        const geom = { screenX, screenY, screenW, screenH };

        // text must not collide with the screenshot's outer device area
        const outer = {
          left: screenX - devicePad,
          top: screenY - devicePad,
          right: screenX + screenW + devicePad,
          bottom: screenY + screenH + devicePad,
        };
        for (const rect of textRects)
          assert(
            !(
              rect.left < outer.right &&
              rect.left + rect.width > outer.left &&
              rect.top < outer.bottom &&
              rect.top + rect.height > outer.top
            ),
            `${rect.label}: text overlaps the screenshot area; shorten the copy or choose another template`
          );

        // ----- footer and notice -----
        let footerSvg = "";
        const footerLine = addText(
          locale.footer,
          {
            label: "footer",
            color: colors.muted,
            desired: footerSize,
            min: 16,
            maxWidth: 940 * sx,
            weight: 400,
            x: width / 2,
            y: footerY,
            anchor: "middle",
          }
        );
        footerSvg += footerLine.svg;
        let noticeSvg = "";
        if (hasNotice) {
          const noticeText = locale.appLanguageNotice;
          const notice = addText(noticeText, {
            label: "notice",
            color: colors.accent,
            contrastBg: colors.accentSoft,
            desired: noticeSize,
            min: 17,
            maxWidth: 880 * sx,
            weight: 700,
            x: width / 2,
            y: design.notice === "line" ? pillBottom - 10 * typeScale : noticeTextY,
            anchor: "middle",
          });
          if (design.notice === "pill") {
            const pillW = Math.min(940 * sx, notice.width + 52 * typeScale);
            noticeSvg =
              `<rect x="${f((width - pillW) / 2)}" y="${f(pillTop)}" width="${f(
                pillW
              )}" height="${f(pillH)}" rx="${f(pillH / 2)}" fill="${
                colors.accentSoft
              }" stroke="${colors.accent}" stroke-opacity=".5" stroke-width="${f(
                1.5 * typeScale
              )}"/>` + notice.svg;
          } else {
            noticeSvg = notice.svg;
          }
        }

        // ----- background and device -----
        const background = backgroundLayers(design, colors, width, height, sx, sy);
        const device = deviceLayers(design, colors, geom, capture, sx, sy, typeScale);
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <defs>${background.defs}${device.defs}<filter id="shadow" x="-30%" y="-15%" width="160%" height="150%"><feDropShadow dx="0" dy="${f(
          22 * sy
        )}" stdDeviation="${f(24 * sx)}" flood-color="${
          colors.shadow
        }" flood-opacity="${design.theme === "light" ? 0.2 : 0.46}"/></filter></defs>
        ${background.body}
        ${chrome}
        ${textSvg.join("\n")}
        ${device.body}
        ${footerSvg}
        ${noticeSvg}
        </svg>`;
        const rendered = new Resvg(svg, { font: fontOptions }).render().asPng();
        const png = await sharp(rendered)
          .flatten({ background: colors.background })
          .removeAlpha()
          .png()
          .toBuffer();
        const metadata = await sharp(png).metadata();
        assert(
          metadata.width === width &&
            metadata.height === height &&
            metadata.channels === 3 &&
            !metadata.hasAlpha,
          "Unexpected export dimensions or color mode"
        );
        const name = `${localeId}-${String(index + 1).padStart(2, "0")}-${slide.id}.png`;
        const relativeOutput = `${localeId}/${name}`;
        const target = path.join(staging, relativeOutput);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, png);
        planned.add(relativeOutput);
        previewTiles.push({
          input: await sharp(png).resize({ width: 300 }).toBuffer(),
          left: 30 + index * 324,
          top: 30,
        });
        records.push({
          file: relativeOutput,
          slide: slide.id,
          design,
          direction: rtl ? "rtl" : "ltr",
          uiLocale: copy.uiLocale,
          title: copy.title,
          subtitle: copy.subtitle ?? [],
          source: path.relative(base, sourceFile).replace(/\\/g, "/"),
          sourceDimensions: [source.width, source.height],
          sourceSha256: digest(raw),
          crop,
          screenBox: {
            left: f(screenX),
            top: f(screenY),
            width: f(screenW),
            height: f(screenH),
          },
          palette: {
            background: colors.background,
            ink: colors.ink,
            muted: colors.muted,
            accent: colors.accent,
          },
          contrast: contrastReport,
          sha256: digest(png),
          textSizes: typeSizes,
        });
      }
      const tileHeight = Math.round((300 * height) / width);
      const preview = await sharp({
        create: {
          width: 36 + config.slides.length * 324,
          height: 60 + tileHeight,
          channels: 3,
          background: "#ECEFF2",
        },
      })
        .composite(previewTiles)
        .png()
        .toBuffer();
      await fs.writeFile(path.join(staging, `preview-${localeId}.png`), preview);
      planned.add(`preview-${localeId}.png`);
      manifest.languages[localeId] = records;
    }
    await fs.writeFile(
      path.join(staging, "manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n"
    );
    planned.add("manifest.json");

    const stale = (await listManaged(output)).filter((rel) => !planned.has(rel));
    if (stale.length && !prune)
      throw new Error(
        `Output contains ${stale.length} stale export(s) not in this render: ${stale
          .slice(0, 4)
          .join(", ")}${stale.length > 4 ? "…" : ""}. Re-run with --prune to remove them, or use a fresh directory.`
      );

    // Refuse to replace any target that is linked to an input (hardlink, symlink or reparse point).
    for (const rel of planned) {
      const target = path.join(output, rel);
      let stat;
      try {
        stat = await fs.stat(target);
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }
      for (const source of sourceStats)
        if (stat.dev === source.dev && stat.ino === source.ino)
          throw new Error(
            `Output would overwrite a source asset linked to ${rel} (${source.path})`
          );
    }

    // Move files into place; the manifest is moved last so it only describes a complete set.
    for (const rel of [...planned].sort()) {
      if (rel === "manifest.json") continue;
      const destination = path.join(output, rel);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.rename(path.join(staging, rel), destination);
    }
    for (const rel of stale) {
      await fs.rm(path.join(output, rel), { force: true });
    }
    if (stale.length) await removeEmptyDirs(output, stale);
    await fs.rename(path.join(staging, "manifest.json"), path.join(output, "manifest.json"));

    return {
      output,
      locales: localeEntries.map(([id]) => id),
      screenshots: localeEntries.length * config.slides.length,
      pruned: stale.length,
    };
  } finally {
    if (staging) await fs.rm(staging, { recursive: true, force: true });
    await fs.rm(lockPath, { force: true }).catch(() => {});
    if (createdOutput) {
      try {
        if (!(await fs.readdir(output)).length) await fs.rmdir(output);
      } catch {
        // Leave the directory if it is no longer empty.
      }
    }
  }
}

async function main() {
  const [configPath, ...args] = process.argv.slice(2);
  if (configPath === "--help" || configPath === "-h")
    return console.log(
      "Usage: node render.cjs config.json --out output-directory [--tools directory] [--overwrite] [--prune]"
    );
  assert(
    configPath && !configPath.startsWith("--"),
    "Usage: node render.cjs config.json --out output-directory [--tools directory] [--overwrite] [--prune]"
  );
  const options = { configPath };
  while (args.length) {
    const flag = args.shift();
    if (flag === "--overwrite") options.overwrite = true;
    else if (flag === "--prune") options.prune = true;
    else if (flag === "--out" || flag === "--tools") {
      const value = args.shift();
      assert(value && !value.startsWith("--"), `Missing value for ${flag}`);
      options[flag === "--out" ? "outDirectory" : "toolDirectory"] = value;
    } else throw new Error(`Unknown option: ${flag}`);
  }
  assert(options.outDirectory, "--out is required");
  assert(
    !options.prune || options.overwrite,
    "--prune removes old exports in the output directory; combine it with --overwrite"
  );
  console.log(JSON.stringify(await renderConfig(options)));
}
module.exports = { renderConfig };
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
