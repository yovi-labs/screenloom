// Orchestrates a render: plan -> glyph check -> compose every card for every
// target and locale -> rasterize -> transactional output + manifest.
const fs = require("node:fs/promises");
const path = require("node:path");
const { ScreenloomError, assert, digest, pad2, posix } = require("./util.cjs");
const { packages } = require("./deps.cjs");
const { loadPlan } = require("./config.cjs");
const { POSTERS, resolveDesign, resolveColors, toneColors } = require("./design.cjs");
const { composeSlide } = require("./compose.cjs");
const { composePoster } = require("./poster.cjs");
const { STORE_LIMITS } = require("./presets.cjs");
const { composeFeatureGraphic, FEATURE_GRAPHIC } = require("./feature-graphic.cjs");
const { checkGlyphs } = require("./fonts.cjs");
const { OutputTransaction, NullSink } = require("./output.cjs");
const { version } = require("../package.json");

const PREVIEW_TILE = 300;
const PREVIEW_SHEET = "#ECEFF2";

function timestamp() {
  const epoch = Number(process.env.SOURCE_DATE_EPOCH);
  return Number.isFinite(epoch) && process.env.SOURCE_DATE_EPOCH !== ""
    ? new Date(epoch * 1000).toISOString()
    : new Date().toISOString();
}

/** Decode each capture once (EXIF-normalized), and each crop once. */
function captureCache(sharp) {
  const files = new Map();
  const crops = new Map();
  const load = async (file) => {
    if (!files.has(file))
      files.set(
        file,
        (async () => {
          const raw = await fs.readFile(file);
          const normalized = await sharp(raw).rotate().png().toBuffer();
          const meta = await sharp(normalized).metadata();
          return { raw, normalized, width: meta.width, height: meta.height, sha256: digest(raw) };
        })()
      );
    return files.get(file);
  };
  return async function get(file, requestedCrop, label) {
    const source = await load(file);
    const crop = requestedCrop ?? { left: 0, top: 0, width: source.width, height: source.height };
    assert(
      crop.left >= 0 && crop.top >= 0 && crop.width > 0 && crop.height > 0 &&
        crop.left + crop.width <= source.width && crop.top + crop.height <= source.height,
      `Crop outside capture bounds: ${label}`
    );
    const key = `${file}|${crop.left},${crop.top},${crop.width},${crop.height}`;
    if (!crops.has(key))
      crops.set(key, sharp(source.normalized).extract(crop).png().toBuffer().then((b) => b.toString("base64")));
    return { source, crop, base64: await crops.get(key), ratio: crop.width / crop.height };
  };
}

async function rasterize({ sharp, Resvg }, svg, fontOptions, background, width, height) {
  const rendered = new Resvg(svg, { font: fontOptions }).render().asPng();
  const png = await sharp(rendered).flatten({ background }).removeAlpha().png().toBuffer();
  const metadata = await sharp(png).metadata();
  assert(
    metadata.width === width && metadata.height === height && metadata.channels === 3 && !metadata.hasAlpha,
    "Unexpected export dimensions or color mode",
    "E_OUTPUT"
  );
  return png;
}

/**
 * Render (or with dryRun, fully validate) a config.
 * @param {object} o
 * @param {string} o.configPath
 * @param {string} [o.outDirectory] required unless dryRun
 * @param {string} [o.toolDirectory] directory containing node_modules
 * @param {boolean} [o.overwrite]
 * @param {boolean} [o.prune]
 * @param {boolean} [o.dryRun] compose and check everything, write nothing
 * @param {Array<string|object>} [o.targets] override config.targets
 */
async function renderConfig({ configPath, outDirectory, toolDirectory, overwrite = false, prune = false, dryRun = false, targets: targetOverride }) {
  const deps = packages(toolDirectory);
  const { sharp, Resvg } = deps;
  const plan = await loadPlan(configPath, { targets: targetOverride });
  const { config, base, localeEntries, fontOptions, targets, nested, featureGraphic } = plan;

  const glyphs = await checkGlyphs(plan);
  if (glyphs.errors.length)
    throw new ScreenloomError(
      `Missing glyphs would render as empty boxes:\n  ${glyphs.errors.join("\n  ")}\nAdd a font that covers them to fonts.files, or fix the copy.`,
      "E_GLYPH"
    );

  const warnings = [...glyphs.warnings];
  for (const target of targets)
    if (config.slides.length > STORE_LIMITS[target.store])
      warnings.push(`${target.id}: ${config.slides.length} cards, but the store accepts at most ${STORE_LIMITS[target.store]} per device type; export will refuse this set.`);

  const logoByRaw = new Map();
  for (let i = 0; i < plan.logoInputs.length; i++) {
    const file = plan.logoFiles[i];
    const bytes = await fs.readFile(file);
    const rendered = /\.svg$/i.test(file) ? new Resvg(bytes, { font: fontOptions }).render().asPng() : bytes;
    logoByRaw.set(
      plan.logoInputs[i],
      (await sharp(rendered).rotate().resize(160, 160, { fit: "inside" }).png().toBuffer()).toString("base64")
    );
  }
  const brandLogo = config.brand.logo ? logoByRaw.get(config.brand.logo) : null;
  const captures = captureCache(sharp);

  const output = dryRun ? null : path.resolve(assertOut(outDirectory));
  const sink = dryRun ? new NullSink() : await OutputTransaction.open(output, { overwrite, prune, sourcePaths: plan.sourcePaths });
  try {
    const manifest = {
      schemaVersion: 2,
      generator: `screenloom@${version}`,
      generatedAt: timestamp(),
      ...(nested ? {} : { dimensions: [targets[0].width, targets[0].height] }),
      sourceVersion: config.sourceVersion ?? null,
      captureNotes: config.captureNotes ?? null,
      paletteSource: config.brand.paletteSource ?? null,
      captureOrientationNormalized: true,
      ...(nested ? { targets: {} } : { languages: {} }),
    };
    let screenshots = 0;

    for (const target of targets) {
      const prefix = nested ? `${target.id}/` : "";
      const languages = {};
      for (const [localeId, locale] of localeEntries) {
        const family = locale.fontFamily ?? config.fonts?.family ?? "sans-serif";
        const records = [];
        const tiles = [];
        for (const [index, slide] of config.slides.entries()) {
          const copy = slide.locales[localeId];
          const label = `${slide.id}/${localeId}`;
          const design = resolveDesign(config.design, slide.design);
          const poster = POSTERS.includes(design.template);
          const appColors = { ...config.brand.colors, ...(slide.colors ?? {}) };
          const colors = poster ? toneColors(appColors, design.tone) : resolveColors(appColors, design.theme);
          const sourceFile = plan.localFile(copy.capture);
          const crop = copy.crop ?? slide.crop;
          const capture = await captures(sourceFile, crop, label);
          const card = (poster ? composePoster : composeSlide)({
            cropped: Boolean(crop),
            canvas: target, design, colors, copy, locale, localeId, label,
            brandName: config.brand.name,
            logo: slide.logo ? logoByRaw.get(slide.logo) : brandLogo,
            capture: capture.base64, ratio: capture.ratio,
            index, count: config.slides.length,
            text: { Resvg, fontOptions, family, pickFamily: glyphs.pickFamily[localeId] },
          });
          const file = `${prefix}${localeId}/${localeId}-${pad2(index + 1)}-${slide.id}.png`;
          let sha256 = null;
          if (!dryRun) {
            const png = await rasterize(deps, card.svg, fontOptions, colors.background, target.width, target.height);
            await sink.write(file, png);
            sha256 = digest(png);
            tiles.push({
              input: await sharp(png).resize({ width: PREVIEW_TILE }).toBuffer(),
              left: 30 + index * 324,
              top: 30,
            });
          } else await sink.write(file);
          screenshots++;
          records.push({
            file,
            slide: slide.id,
            design,
            direction: locale.direction === "rtl" ? "rtl" : "ltr",
            uiLocale: copy.uiLocale,
            title: copy.title,
            subtitle: copy.subtitle,
            source: posix(path.relative(base, sourceFile)),
            sourceDimensions: [capture.source.width, capture.source.height],
            sourceSha256: capture.source.sha256,
            crop: capture.crop,
            screenBox: card.screenBox,
            palette: { background: colors.background, ink: colors.ink, muted: colors.muted, accent: colors.accent },
            contrast: card.contrast,
            sha256,
            textSizes: card.textSizes,
          });
        }
        if (!dryRun) {
          const tileHeight = Math.round((PREVIEW_TILE * target.height) / target.width);
          const preview = await sharp({
            create: { width: 36 + config.slides.length * 324, height: 60 + tileHeight, channels: 3, background: PREVIEW_SHEET },
          })
            .composite(tiles)
            .png()
            .toBuffer();
          await sink.write(`${prefix}preview-${localeId}.png`, preview);
        }
        languages[localeId] = records;
      }
      if (nested)
        manifest.targets[target.id] = { store: target.store, label: target.label, dimensions: [target.width, target.height], languages };
      else manifest.languages = languages;
    }

    if (featureGraphic) manifest.featureGraphic = await renderFeatureGraphics({ plan, deps, captures, logo: brandLogo, sink, dryRun, pickFamily: glyphs.pickFamily });
    if (warnings.length) manifest.warnings = warnings;

    const result = {
      output,
      locales: localeEntries.map(([id]) => id),
      targets: targets.map((t) => t.id),
      screenshots,
      featureGraphics: featureGraphic ? localeEntries.length : 0,
      warnings,
    };
    if (dryRun) return { ...result, dryRun: true, files: [...sink.planned], manifest };
    result.pruned = await sink.commit(manifest);
    return result;
  } finally {
    await sink.close();
  }
}

async function renderFeatureGraphics({ plan, deps, captures, logo, sink, dryRun, pickFamily = {} }) {
  const { config, localeEntries, fontOptions, featureGraphic: fg, base } = plan;
  const { Resvg } = deps;
  const design = { theme: "dark", background: fg.design?.tone ? "plain" : "glow", align: "start", ...(fg.design ?? {}) };
  const appColors = { ...config.brand.colors, ...(fg.colors ?? {}) };
  const colors = design.tone ? toneColors(appColors, design.tone) : resolveColors(appColors, design.theme);
  const out = {};
  for (const [localeId, locale] of localeEntries) {
    const entry = fg.locales[localeId];
    const captureRel = entry.capture ?? fg.capture;
    let capture = null;
    let sourceFile = null;
    if (captureRel) {
      sourceFile = plan.localFile(captureRel);
      const loaded = await captures(sourceFile, entry.crop ?? fg.crop, `featureGraphic/${localeId}`);
      capture = { ...loaded, uiLocale: entry.uiLocale ?? fg.uiLocale };
    }
    const card = composeFeatureGraphic({
      design, colors, entry, locale, localeId, capture, logo,
      brandName: config.brand.name,
      text: { Resvg, fontOptions, family: locale.fontFamily ?? config.fonts?.family ?? "sans-serif", pickFamily: pickFamily[localeId] },
    });
    const file = `feature-graphic-${localeId}.png`;
    let sha256 = null;
    if (!dryRun) {
      const png = await rasterize(deps, card.svg, fontOptions, colors.background, FEATURE_GRAPHIC.width, FEATURE_GRAPHIC.height);
      await sink.write(file, png);
      sha256 = digest(png);
    } else await sink.write(file);
    out[localeId] = {
      file,
      dimensions: [FEATURE_GRAPHIC.width, FEATURE_GRAPHIC.height],
      design,
      tagline: entry.tagline,
      ...(capture
        ? { uiLocale: capture.uiLocale, source: posix(path.relative(base, sourceFile)), sourceSha256: capture.source.sha256, crop: capture.crop, screenBox: card.screenBox }
        : {}),
      palette: { background: colors.background, ink: colors.ink, muted: colors.muted, accent: colors.accent },
      contrast: card.contrast,
      textSizes: card.textSizes,
      sha256,
    };
  }
  return out;
}

function assertOut(outDirectory) {
  assert(typeof outDirectory === "string" && outDirectory, "--out is required", "E_OUTPUT");
  return outDirectory;
}

module.exports = { renderConfig };
