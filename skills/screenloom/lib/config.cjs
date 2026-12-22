// Load a render config, validate it completely, and resolve every asset path.
// Validation is pure (no output writes) so `screenloom validate` and the
// renderer share the exact same rules.
const fs = require("node:fs/promises");
const path = require("node:path");
const { assert, canonical, language, isObject, singleLine } = require("./util.cjs");
const { POSTERS, validateDesign, resolveDesign, validateColors } = require("./design.cjs");
const { resolveTargets } = require("./presets.cjs");

const LOCALE_ID = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;
const SLIDE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLACEHOLDER = /\b(TODO|TBD|FIXME|lorem ipsum)\b/i;
const ROOT_KEYS = new Set([
  "$schema", "$comment", "brand", "canvas", "targets", "fonts", "design", "sourceVersion",
  "captureNotes", "locales", "slides", "featureGraphic",
]);

function lines(value, max, label, required = false) {
  const result = value === undefined ? [] : value;
  assert(
    Array.isArray(result) && result.length <= max && (!required || result.length > 0),
    `${label}: expected ${required ? "one to " : "up to "}${max} lines`
  );
  result.forEach((line) => assert(singleLine(line), `${label}: use nonempty separate text lines`));
  return result;
}
function noPlaceholder(text, label) {
  assert(
    !PLACEHOLDER.test(text),
    `${label}: replace placeholder copy ("${text}") with a real, truthful benefit before rendering`
  );
}
function validateCrop(crop, label) {
  if (crop === undefined) return;
  assert(
    isObject(crop) && ["left", "top", "width", "height"].every((k) => Number.isInteger(crop[k])),
    `${label}: crop must be integer {left, top, width, height}`
  );
}

/**
 * @param {string} configPath
 * @param {{targets?: Array<string|object>}} [options]
 * @returns {Promise<Plan>} normalized, validated plan
 */
async function loadPlan(configPath, options = {}) {
  const configFile = path.resolve(configPath);
  let config;
  try {
    config = JSON.parse(await fs.readFile(configFile, "utf8"));
  } catch (error) {
    assert(false, `Cannot read config ${configFile}: ${error.message}`);
  }
  assert(isObject(config), "Config must be a JSON object");
  for (const key of Object.keys(config))
    assert(ROOT_KEYS.has(key), `Unknown config key "${key}" (see schema/screenloom.schema.json)`);
  const base = path.dirname(configFile);

  // Every input file is tracked so outputs can never replace a source asset.
  const sourceFiles = new Set([canonical(configFile)]);
  const sourcePaths = [configFile];
  const localFile = (relative) => {
    assert(
      typeof relative === "string" && relative && !/^[a-z]+:\/\//i.test(relative),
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

  assert(config.canvas === undefined || config.targets === undefined, "Use either canvas or targets, not both");
  const { targets, nested } = resolveTargets(config, options.targets);
  assert(config.brand && singleLine(config.brand.name), "brand.name is required");
  validateColors(config.brand.colors, "brand.colors");
  if (config.brand.paletteSource !== undefined) {
    const source = config.brand.paletteSource;
    assert(
      typeof source === "string" || (Array.isArray(source) && source.every((item) => typeof item === "string")),
      "brand.paletteSource must be a string or an array of strings"
    );
  }
  validateDesign(config.design, "design");
  for (const key of ["sourceVersion", "captureNotes"])
    if (config[key] !== undefined) {
      assert(typeof config[key] === "string", `${key} must be a string`);
      noPlaceholder(config[key], key);
    }
  assert(
    Array.isArray(config.slides) && config.slides.length > 0 && config.slides.length <= 20,
    "Provide an ordered slides array (1–20 cards; check store limits separately)"
  );
  const localeEntries = Object.entries(config.locales ?? {});
  assert(localeEntries.length > 0, "Provide at least one locale");
  assert(localeEntries.length <= 40, "Provide at most 40 locales per run (split large sets into separate configs)");
  assert(
    new Set(localeEntries.map(([id]) => id.toLowerCase())).size === localeEntries.length,
    "Locale IDs must be distinct on case-insensitive filesystems"
  );
  assert(new Set(config.slides.map((slide) => slide?.id)).size === config.slides.length, "Slide IDs must be unique");

  // Poster cards draw no footer, so only the framed templates need one.
  const drawsFooter = config.slides.some((slide) => !POSTERS.includes(resolveDesign(config.design, slide?.design).template));
  for (const [id, locale] of localeEntries) {
    assert(LOCALE_ID.test(id), `Unsafe locale ID: ${id}`);
    assert(isObject(locale), `Locale ${id}: expected an object`);
    assert(["ltr", "rtl"].includes(locale.direction ?? "ltr"), `Invalid direction for ${id}`);
    if (drawsFooter || locale.footer !== undefined) {
      assert(singleLine(locale.footer), `${id}: supply a single-line localized footer`);
      noPlaceholder(locale.footer, `${id} footer`);
    }
    if (locale.appLanguageNotice !== undefined) {
      assert(singleLine(locale.appLanguageNotice), `${id}: appLanguageNotice must be a single text line`);
      noPlaceholder(locale.appLanguageNotice, `${id} appLanguageNotice`);
    }
    if (locale.fontFamily !== undefined)
      assert(typeof locale.fontFamily === "string" && locale.fontFamily.trim(), `${id}: fontFamily must be a nonempty string`);
  }

  for (const [index, slide] of config.slides.entries()) {
    assert(isObject(slide), `Slide ${index + 1}: expected an object`);
    assert(typeof slide.id === "string" && SLIDE_ID.test(slide.id), `Unsafe slide ID: ${slide?.id}`);
    assert(isObject(slide.locales), `${slide.id}: locales map is required`);
    if (slide.colors !== undefined) validateColors(slide.colors, `${slide.id}.colors`);
    validateDesign(slide.design, `${slide.id}.design`);
    validateCrop(slide.crop, slide.id);
    if (slide.logo !== undefined) localFile(slide.logo);
    for (const [localeId, locale] of localeEntries) {
      const copy = slide.locales[localeId];
      const label = `${slide.id}/${localeId}`;
      assert(isObject(copy), `Missing ${localeId} copy for ${slide.id}`);
      assert(typeof copy.uiLocale === "string" && LOCALE_ID.test(copy.uiLocale), `${label}: uiLocale is required: the language visible in this capture, e.g. "en"`);
      assert(
        language(copy.uiLocale) === language(localeId) || locale.appLanguageNotice,
        `${label}: disclose the actual available app languages with appLanguageNotice`
      );
      lines(copy.title, 2, `${label} title`, true);
      copy.subtitle = lines(copy.subtitle, 2, `${label} subtitle`);
      if (copy.kicker !== undefined)
        assert(singleLine(copy.kicker), `${label}: kicker must be a single text line`);
      for (const text of [...copy.title, ...(copy.subtitle ?? []), copy.kicker ?? ""]) noPlaceholder(text, label);
      validateCrop(copy.crop, label);
    }
  }

  const featureGraphic = validateFeatureGraphic(config, localeEntries);

  const fontInput = config.fonts?.files ?? [];
  assert(Array.isArray(fontInput), "fonts.files must be an array");
  const fontFiles = fontInput.map(localFile);
  assert(
    fontFiles.length > 0 || config.fonts?.loadSystemFonts === true,
    "Provide real font files or explicitly enable loadSystemFonts"
  );
  const logoInputs = [
    ...new Set([config.brand.logo, ...config.slides.map((slide) => slide.logo)].filter(Boolean)),
  ];
  const logoFiles = logoInputs.map(localFile);
  await Promise.all(
    [...fontFiles, ...logoFiles].map((file) =>
      fs.access(file).catch(() => assert(false, `Asset not found: ${file}`))
    )
  );

  // Resolve every capture before output inode identities are snapshotted.
  for (const slide of config.slides)
    for (const [localeId] of localeEntries) localFile(slide.locales[localeId].capture);
  if (featureGraphic)
    for (const [localeId] of localeEntries) {
      const capture = featureGraphic.locales[localeId].capture ?? featureGraphic.capture;
      if (capture) localFile(capture);
    }

  return {
    configFile,
    base,
    config,
    targets,
    nested,
    localeEntries,
    featureGraphic,
    fontFiles,
    fontOptions: {
      fontFiles,
      loadSystemFonts: config.fonts?.loadSystemFonts === true,
      defaultFontFamily: config.fonts?.family ?? "sans-serif",
    },
    logoInputs,
    logoFiles,
    sourcePaths,
    localFile,
  };
}

function validateFeatureGraphic(config, localeEntries) {
  const fg = config.featureGraphic;
  if (fg === undefined) return null;
  assert(isObject(fg), "featureGraphic must be an object");
  const allowed = ["capture", "crop", "uiLocale", "design", "colors", "locales"];
  for (const key of Object.keys(fg))
    assert(allowed.includes(key), `featureGraphic: unknown key "${key}" (use ${allowed.join(", ")})`);
  if (fg.design !== undefined) {
    assert(isObject(fg.design), "featureGraphic.design must be an object");
    for (const key of Object.keys(fg.design))
      assert(["tone", "theme", "background", "align"].includes(key), `featureGraphic.design: unknown option "${key}" (use tone, theme, background, align)`);
    validateDesign(fg.design, "featureGraphic");
  }
  if (fg.colors !== undefined) validateColors(fg.colors, "featureGraphic.colors");
  validateCrop(fg.crop, "featureGraphic");
  assert(isObject(fg.locales), "featureGraphic.locales is required (a tagline per locale)");
  for (const [localeId, locale] of localeEntries) {
    const entry = fg.locales[localeId];
    const label = `featureGraphic/${localeId}`;
    assert(isObject(entry), `Missing ${localeId} entry for featureGraphic`);
    lines(entry.tagline, 2, `${label} tagline`, true);
    entry.tagline.forEach((text) => noPlaceholder(text, label));
    validateCrop(entry.crop, label);
    const capture = entry.capture ?? fg.capture;
    if (capture) {
      const uiLocale = entry.uiLocale ?? fg.uiLocale;
      assert(typeof uiLocale === "string" && LOCALE_ID.test(uiLocale), `${label}: uiLocale is required when a capture is shown`);
      assert(
        language(uiLocale) === language(localeId) || locale.appLanguageNotice,
        `${label}: disclose the actual available app languages with appLanguageNotice`
      );
    }
  }
  return fg;
}

module.exports = { loadPlan, LOCALE_ID, SLIDE_ID };
