// Google Play feature graphic (1024×500, RGB, no alpha): brand lockup,
// localized tagline and an optional real capture bleeding off the bottom edge.
const { assert, f, language, xml } = require("./util.cjs");
const { TextSetter } = require("./text.cjs");
const { FEATURE_GRAPHIC } = require("./presets.cjs");

const W = FEATURE_GRAPHIC.width;
const H = FEATURE_GRAPHIC.height;
const MARGIN = 56;
const CAPTURE_W = 300;
const CAPTURE_TOP = 52;

function background(design, colors, captureCx) {
  const glow = (opacity) =>
    `<radialGradient id="fgGlow" cx="${f((captureCx / W) * 100)}%" cy="60%" r="60%"><stop offset="0" stop-color="${colors.accent}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${colors.accent}" stop-opacity="0"/></radialGradient>`;
  let defs = "";
  let body = `<rect width="${W}" height="${H}" fill="${colors.background}"/>`;
  if (design.background === "plain") return { defs, body };
  if (design.background === "grid") {
    defs += `<pattern id="fgGrid" width="48" height="48" patternUnits="userSpaceOnUse"><path d="M 48 0 L 0 0 0 48" fill="none" stroke="${colors.ink}" stroke-opacity=".07" stroke-width="1"/></pattern>`;
    body += `<rect width="${W}" height="${H}" fill="url(#fgGrid)"/>`;
  }
  if (design.background === "rings")
    body += `<g opacity=".14" fill="none" stroke="${colors.accent}" stroke-width="2">${[230, 290, 350]
      .map((r) => `<circle cx="${f(captureCx)}" cy="${H}" r="${r}"/>`)
      .join("")}</g>`;
  defs += glow(design.background === "glow" ? 0.24 : 0.12);
  body += `<rect width="${W}" height="${H}" fill="url(#fgGlow)"/>`;
  return { defs, body };
}

/**
 * @param {object} p
 * @param {object} p.design resolved {tone?, theme, background, align}
 * @param {object} p.colors resolved colors
 * @param {object} p.entry featureGraphic.locales[localeId]
 * @param {object} p.locale locale settings
 * @param {string} p.localeId
 * @param {string} p.brandName
 * @param {string|null} p.logo base64 PNG
 * @param {{base64:string, ratio:number, uiLocale:string}|null} p.capture
 * @param {object} p.text {Resvg, fontOptions, family}
 */
function composeFeatureGraphic(p) {
  const { colors, design, entry, locale, localeId, capture } = p;
  const rtl = locale.direction === "rtl";
  const setter = new TextSetter({ ...p.text, typeScale: 1, width: W, height: H });

  // Capture sits on the trailing side (right for LTR, left for RTL).
  const captureX = capture ? (rtl ? MARGIN : W - MARGIN - CAPTURE_W) : 0;
  const captureCx = capture ? captureX + CAPTURE_W / 2 : W / 2;
  const columnLeft = capture && rtl ? captureX + CAPTURE_W + 48 : MARGIN;
  const columnRight = capture && !rtl ? captureX - 48 : W - MARGIN;
  const columnWidth = columnRight - columnLeft;
  const centered = design.align === "center" && !capture;
  const anchor = centered ? "middle" : rtl ? "end" : "start";
  const x = centered ? W / 2 : rtl ? columnRight : columnLeft;

  // Brand lockup.
  let lockup = "";
  const logoSize = 64;
  let brandX = x;
  if (p.logo) {
    const logoX = centered ? W / 2 - logoSize / 2 : rtl ? columnRight - logoSize : columnLeft;
    lockup += `<image x="${f(logoX)}" y="40" width="${logoSize}" height="${logoSize}" xlink:href="data:image/png;base64,${p.logo}"/>`;
    if (!centered) brandX = rtl ? logoX - 20 : logoX + logoSize + 20;
  }
  const brandY = p.logo && centered ? 142 : 84;
  lockup += setter.place(p.brandName, {
    label: "brand", color: colors.ink, desired: 32, min: 20, maxWidth: columnWidth - (p.logo && !centered ? logoSize + 20 : 0),
    weight: 700, x: brandX, y: brandY, anchor,
  }).svg;

  // Tagline: first line ink, second line accent, vertically centered below the lockup.
  const size = design.tone ? 68 : 54;
  const leading = rtl ? 1.3 : 1.16;
  const lineCount = entry.tagline.length;
  let y = (p.logo && centered ? 250 : 232) + (lineCount === 1 ? 30 : 0);
  const taglineSvg = [];
  entry.tagline.forEach((line, i) => {
    const placed = setter.place(line, {
      label: `tagline-${i + 1}`, color: i && !design.tone ? colors.accent : colors.ink, desired: size, min: 30,
      maxWidth: columnWidth, weight: 700, x, y, anchor,
    });
    taglineSvg.push(placed.svg);
    y += placed.size * leading;
  });

  let notice = "";
  if (capture && language(capture.uiLocale) !== language(localeId))
    notice = setter.place(locale.appLanguageNotice, {
      label: "notice", color: colors.muted, desired: 20, min: 16, maxWidth: columnWidth, weight: 400,
      x, y: H - 44, anchor,
    }).svg;

  let device = "";
  let defs = "";
  let screenBox = null;
  if (capture) {
    const screenH = CAPTURE_W / capture.ratio;
    setter.assertClear(
      { left: captureX - 8, top: CAPTURE_TOP - 8, right: captureX + CAPTURE_W + 8, bottom: H },
      "the capture"
    );
    defs += `<clipPath id="fgScreen"><rect x="${captureX}" y="${CAPTURE_TOP}" width="${CAPTURE_W}" height="${f(
      screenH + 40
    )}" rx="28"/></clipPath><filter id="fgShadow" x="-30%" y="-15%" width="160%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="${colors.shadow}" flood-opacity="${design.theme === "light" ? 0.2 : 0.46}"/></filter>`;
    device =
      `<rect x="${captureX - 8}" y="${CAPTURE_TOP - 8}" width="${CAPTURE_W + 16}" height="${f(screenH + 56)}" rx="36" fill="${colors.frame}" stroke="${colors.frameBorder}" stroke-width="2" filter="url(#fgShadow)"/>` +
      `<g clip-path="url(#fgScreen)"><image x="${captureX}" y="${CAPTURE_TOP}" width="${CAPTURE_W}" height="${f(
        screenH
      )}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${capture.base64}"/></g>`;
    screenBox = { left: captureX, top: CAPTURE_TOP, width: CAPTURE_W, height: f(screenH), visibleHeight: f(Math.min(screenH, H - CAPTURE_TOP)) };
  }

  const bg = background(design, colors, captureCx);
  setter.checkContrast(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>${bg.defs}</defs>${bg.body}</svg>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>${xml(
    p.brandName
  )}</title><defs>${bg.defs}${defs}</defs>${bg.body}${device}${lockup}${taglineSvg.join("")}${notice}</svg>`;
  assert(svg.length > 0, "featureGraphic: empty composition");
  return { svg, screenBox, contrast: setter.contrast, textSizes: setter.sizes };
}

module.exports = { composeFeatureGraphic, FEATURE_GRAPHIC };
