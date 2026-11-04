#!/usr/bin/env node
// New vector compositions around authentic local captures; no UI repainting.
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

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
function assert(condition, message) {
  if (!condition) throw new Error(message);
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
  try {
    return {
      sharp: require(require.resolve("sharp", { paths: search })),
      Resvg: require(require.resolve("@resvg/resvg-js", { paths: search }))
        .Resvg,
    };
  } catch {
    throw new Error(
      "Install isolated Node packages sharp and @resvg/resvg-js, or pass --tools the directory containing their node_modules."
    );
  }
}

async function renderConfig({
  configPath,
  outDirectory,
  toolDirectory,
  overwrite = false,
}) {
  const { sharp, Resvg } = packages(toolDirectory);
  const configFile = path.resolve(configPath);
  const config = JSON.parse(await fs.readFile(configFile, "utf8"));
  const base = path.dirname(configFile);
  const output = path.resolve(outDirectory);
  const sourceFiles = new Set([canonical(configFile)]);
  const localFile = (relative) => {
    assert(
      typeof relative === "string" &&
        relative &&
        !/^[a-z]+:\/\//i.test(relative),
      "Assets must be local file paths"
    );
    const file = path.resolve(base, relative);
    sourceFiles.add(canonical(file));
    return file;
  };
  let existing = [];
  try {
    existing = await fs.readdir(output);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  assert(
    !existing.length || overwrite,
    "Output is nonempty. Choose a new directory or explicitly pass --overwrite for your own exports."
  );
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
    "This template needs a portrait canvas between 320 and 8192 pixels per side"
  );
  assert(
    config.brand &&
      typeof config.brand.name === "string" &&
      config.brand.name.trim(),
    "brand.name is required"
  );
  assert(
    Array.isArray(config.slides) &&
      config.slides.length > 0 &&
      config.slides.length <= 20,
    "Provide an ordered slides array (1–20 cards; check store limits separately)"
  );
  const localeEntries = Object.entries(config.locales ?? {});
  assert(localeEntries.length > 0, "Provide at least one locale");
  assert(
    new Set(localeEntries.map(([id]) => id.toLowerCase())).size ===
      localeEntries.length,
    "Locale IDs must be distinct on case-insensitive filesystems"
  );
  assert(
    new Set(config.slides.map((slide) => slide.id)).size ===
      config.slides.length,
    "Slide IDs must be unique"
  );
  const fontFiles = (config.fonts?.files ?? []).map(localFile);
  assert(
    fontFiles.length > 0 || config.fonts?.loadSystemFonts === true,
    "Provide real font files or explicitly enable loadSystemFonts"
  );
  await Promise.all(fontFiles.map((file) => fs.access(file)));
  const fontOptions = {
    fontFiles,
    loadSystemFonts: config.fonts?.loadSystemFonts === true,
    defaultFontFamily: config.fonts?.family ?? "sans-serif",
  };
  let logo;
  if (config.brand.logo) {
    const file = localFile(config.brand.logo);
    const bytes = await fs.readFile(file);
    const rendered = /\.svg$/i.test(file)
      ? new Resvg(bytes, { font: fontOptions }).render().asPng()
      : bytes;
    logo = (
      await sharp(rendered)
        .rotate()
        .resize(160, 160, { fit: "inside" })
        .png()
        .toBuffer()
    ).toString("base64");
  }
  const manifest = {
    generatedAt: new Date().toISOString(),
    dimensions: [width, height],
    sourceVersion: config.sourceVersion ?? null,
    captureNotes: config.captureNotes ?? null,
    captureOrientationNormalized: true,
    languages: {},
  };
  const plans = [];
  const sx = width / 1080;
  const sy = height / 1920;
  const typeScale = Math.min(sx, sy);
  const defaultColors = {
    background: "#173A5E",
    ink: "#F7F5EF",
    muted: "#D9E2EC",
    accent: "#D2AA66",
    frame: "#16202A",
    frameBorder: "#85929D",
    frameInk: "#0E151C",
    frameShine: "#70808D",
    shadow: "#0A1016",
  };
  for (const [localeId, locale] of localeEntries) {
    assert(
      /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(localeId),
      `Unsafe locale ID: ${localeId}`
    );
    assert(
      ["ltr", "rtl"].includes(locale.direction ?? "ltr"),
      `Invalid direction for ${localeId}`
    );
    const rtl = locale.direction === "rtl";
    const family = locale.fontFamily ?? config.fonts?.family ?? "sans-serif";
    const records = [];
    const previewTiles = [];
    for (const [index, slide] of config.slides.entries()) {
      assert(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slide.id),
        `Unsafe slide ID: ${slide.id}`
      );
      const copy = slide.locales?.[localeId];
      assert(copy, `Missing ${localeId} copy for ${slide.id}`);
      assert(
        typeof copy.uiLocale === "string" &&
          /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(copy.uiLocale),
        `${slide.id}/${localeId}: uiLocale is required`
      );
      const mismatchedLanguage = language(copy.uiLocale) !== language(localeId);
      assert(
        !mismatchedLanguage ||
          (typeof locale.appLanguageNotice === "string" &&
            locale.appLanguageNotice.trim()),
        `${slide.id}/${localeId}: disclose the actual available app languages with appLanguageNotice`
      );
      const title = lines(copy.title, 2, `${slide.id}/${localeId} title`, true);
      const subtitle = lines(
        copy.subtitle,
        2,
        `${slide.id}/${localeId} subtitle`
      );
      const colors = {
        ...defaultColors,
        ...config.brand.colors,
        ...slide.colors,
      };
      Object.entries(colors).forEach(([key, value]) =>
        assert(
          /^#[a-f0-9]{6}$/i.test(value),
          `Use a six-digit hex color for ${key}`
        )
      );
      const sourceFile = localFile(copy.capture);
      const raw = await fs.readFile(sourceFile);
      const normalized = await sharp(raw).rotate().png().toBuffer();
      const source = await sharp(normalized).metadata();
      const crop = copy.crop ??
        slide.crop ?? {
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
      const boxHeight = 1290 * sy;
      const screenWidth = Math.min(
        800 * sx,
        (boxHeight * crop.width) / crop.height
      );
      const screenHeight = (screenWidth * crop.height) / crop.width;
      const screenX = (width - screenWidth) / 2;
      const screenY = 574 * sy;
      const pad = 18 * sx;
      const typeSizes = [];
      const textLine = (
        text,
        x,
        y,
        desiredSize,
        minSize,
        availableWidth,
        weight,
        color,
        label,
        anchor
      ) => {
        if (!text) return "";
        assert(
          typeof text === "string" && text.trim() && !/[\r\n]/.test(text),
          `${label}: expected a single text line`
        );
        const size = desiredSize * typeScale;
        const sample = `<svg xmlns="http://www.w3.org/2000/svg" width="20000" height="1000"><text x="1000" y="500" font-family="${xml(
          family
        )}" font-size="${size}" font-weight="${weight}">${xml(
          text
        )}</text></svg>`;
        const bounds = new Resvg(sample, { font: fontOptions }).getBBox();
        assert(
          bounds?.width > 0,
          `${label}: no visible glyphs; check font availability`
        );
        const fitted = Math.min(size, (size * availableWidth) / bounds.width);
        assert(
          fitted >= minSize * typeScale,
          `${label}: text is too long for a readable line; shorten the copy`
        );
        typeSizes.push({ label, size: Number(fitted.toFixed(2)) });
        return `<text x="${x}" y="${y}" text-anchor="${
          anchor ?? (rtl ? "end" : "start")
        }" font-family="${xml(
          family
        )}" font-size="${fitted}" font-weight="${weight}" fill="${color}">${xml(
          text
        )}</text>`;
      };
      const textX = (rtl ? 1000 : 80) * sx;
      const footer = [
        locale.footer ?? "",
        mismatchedLanguage ? locale.appLanguageNotice : "",
      ]
        .filter(Boolean)
        .join(" · ");
      assert(footer, `${localeId}: supply a localized footer`);
      const brandX = (logo ? 173 : 80) * sx;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <defs><clipPath id="screen"><rect x="${screenX}" y="${screenY}" width="${screenWidth}" height="${screenHeight}" rx="${
        34 * sx
      }"/></clipPath><filter id="shadow" x="-30%" y="-15%" width="160%" height="150%"><feDropShadow dx="0" dy="${
        22 * sy
      }" stdDeviation="${20 * sx}" flood-color="${
        colors.shadow
      }" flood-opacity=".22"/></filter></defs>
        <rect width="${width}" height="${height}" fill="${colors.background}"/>
        <g opacity=".10" fill="none" stroke="${colors.accent}" stroke-width="${
        2 * sx
      }">${[650, 705, 760]
        .map(
          (radius) =>
            `<circle cx="${1100 * sx}" cy="${1580 * sy}" r="${radius * sx}"/>`
        )
        .join("")}</g>
        ${
          logo
            ? `<image x="${72 * sx}" y="${54 * sy}" width="${
                78 * typeScale
              }" height="${
                78 * typeScale
              }" xlink:href="data:image/png;base64,${logo}"/>`
            : ""
        }
        ${textLine(
          config.brand.name,
          brandX,
          105 * sy,
          39,
          24,
          650 * sx,
          700,
          colors.ink,
          "brand",
          "start"
        )}
        ${textLine(
          `${String(index + 1).padStart(2, "0")} / ${String(
            config.slides.length
          ).padStart(2, "0")}`,
          1000 * sx,
          104 * sy,
          25,
          20,
          150 * sx,
          400,
          colors.muted,
          "sequence",
          "end"
        )}
        ${textLine(
          copy.kicker,
          textX,
          181 * sy,
          rtl ? 30 : 25,
          20,
          920 * sx,
          700,
          colors.muted,
          "kicker"
        )}
        ${title
          .map((line, i) =>
            textLine(
              line,
              textX,
              (290 + i * 111) * sy,
              rtl ? 100 : 94,
              64,
              920 * sx,
              700,
              i ? colors.accent : colors.ink,
              `title-${i + 1}`
            )
          )
          .join("")}
        ${subtitle
          .map((line, i) =>
            textLine(
              line,
              textX,
              (466 + i * 42) * sy,
              rtl ? 34 : 33,
              26,
              920 * sx,
              400,
              colors.muted,
              `subtitle-${i + 1}`
            )
          )
          .join("")}
        <rect x="${screenX - pad}" y="${screenY - pad}" width="${
        screenWidth + 2 * pad
      }" height="${screenHeight + 2 * pad}" rx="${53 * sx}" fill="${
        colors.frame
      }" stroke="${colors.frameBorder}" stroke-width="${
        2 * sx
      }" filter="url(#shadow)"/>
        <g clip-path="url(#screen)"><image x="${screenX}" y="${screenY}" width="${screenWidth}" height="${screenHeight}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${capture}"/></g>
        <rect x="${screenX}" y="${screenY}" width="${screenWidth}" height="${screenHeight}" rx="${
        34 * sx
      }" fill="none" stroke="${colors.frameInk}" stroke-width="${2 * sx}"/>
        ${
          screenHeight > screenWidth
            ? `<path d="M${485 * sx} ${screenY - 12 * sx}H${
                595 * sx
              }" stroke="${colors.frameShine}" stroke-width="${
                4 * sx
              }" stroke-linecap="round"/>`
            : ""
        }
        ${textLine(
          footer,
          width / 2,
          1905 * sy,
          20,
          16,
          940 * sx,
          400,
          colors.muted,
          "footer",
          "middle"
        )}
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
      const name = `${localeId}-${String(index + 1).padStart(2, "0")}-${
        slide.id
      }.png`;
      const relativeOutput = `${localeId}/${name}`;
      plans.push({ file: relativeOutput, bytes: png });
      previewTiles.push({
        input: await sharp(png).resize({ width: 300 }).toBuffer(),
        left: 30 + index * 324,
        top: 30,
      });
      records.push({
        file: relativeOutput,
        slide: slide.id,
        direction: rtl ? "rtl" : "ltr",
        uiLocale: copy.uiLocale,
        title,
        subtitle,
        source: path.relative(base, sourceFile).replace(/\\/g, "/"),
        sourceDimensions: [source.width, source.height],
        sourceSha256: digest(raw),
        crop,
        screenBox: {
          left: screenX,
          top: screenY,
          width: screenWidth,
          height: screenHeight,
        },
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
    plans.push({ file: `preview-${localeId}.png`, bytes: preview });
    manifest.languages[localeId] = records;
  }
  plans.push({
    file: "manifest.json",
    bytes: Buffer.from(JSON.stringify(manifest, null, 2) + "\n"),
  });
  for (const item of plans)
    assert(
      !sourceFiles.has(canonical(path.join(output, item.file))),
      "Output would overwrite a source asset"
    );
  for (const item of plans) {
    const target = path.join(output, item.file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, item.bytes);
  }
  return {
    output,
    locales: localeEntries.map(([id]) => id),
    screenshots: localeEntries.length * config.slides.length,
  };
}

async function main() {
  const [configPath, ...args] = process.argv.slice(2);
  assert(
    configPath && !configPath.startsWith("--"),
    "Usage: node render.cjs config.json --out output-directory [--tools directory] [--overwrite]"
  );
  const options = { configPath };
  while (args.length) {
    const flag = args.shift();
    if (flag === "--overwrite") options.overwrite = true;
    else if (flag === "--out" || flag === "--tools") {
      const value = args.shift();
      assert(value && !value.startsWith("--"), `Missing value for ${flag}`);
      options[flag === "--out" ? "outDirectory" : "toolDirectory"] = value;
    } else throw new Error(`Unknown option: ${flag}`);
  }
  assert(options.outDirectory, "--out is required");
  console.log(JSON.stringify(await renderConfig(options)));
}
module.exports = { renderConfig };
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
