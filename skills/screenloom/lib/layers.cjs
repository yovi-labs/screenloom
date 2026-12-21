// SVG layers behind and around the capture: backgrounds and device treatments.
// Geometry is authored at 1080×1920 and scaled by sx/sy/ts to any target.
const { f } = require("./util.cjs");
const { mix } = require("./color.cjs");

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

/** Drop shadow filter shared by devices; lighter on light themes. */
function shadowFilter(colors, theme, sx, sy) {
  return `<filter id="shadow" x="-30%" y="-15%" width="160%" height="150%"><feDropShadow dx="0" dy="${f(
    22 * sy
  )}" stdDeviation="${f(24 * sx)}" flood-color="${colors.shadow}" flood-opacity="${theme === "light" ? 0.2 : 0.46}"/></filter>`;
}

module.exports = { backgroundLayers, deviceLayers, shadowFilter };
