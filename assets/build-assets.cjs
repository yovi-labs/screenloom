#!/usr/bin/env node
// Rebuild Screenloom brand assets (icons, wordmark lockups, listing banner,
// brand preview) from one geometric definition. Uses the skill's pinned
// @resvg/resvg-js and bundled Noto fonts:
//   cd skills/screenloom && npm ci && cd ../.. && node assets/build-assets.cjs
const fs = require("node:fs");
const path = require("node:path");

const repo = path.resolve(__dirname, "..");
const skill = path.join(repo, "skills", "screenloom");
const { Resvg } = require(require.resolve("@resvg/resvg-js", { paths: [skill] }));
const fonts = {
  fontFiles: ["NotoSans.ttf", "NotoNaskhArabic.ttf"].map((f) => path.join(skill, "examples", "fonts", f)),
  loadSystemFonts: false,
  defaultFontFamily: "Noto Sans",
};

const MID = "#11243B";
const MINT = "#62F5C4";
const DEEP_MINT = "#087D66";
const PAPER = "#F6F8F2";
const MUTED = "#BBD1D4";
const THEMES = {
  dark: { ink: PAPER, accent: MINT, bg: MID },
  light: { ink: MID, accent: DEEP_MINT, bg: PAPER },
};

/**
 * The mark ("Store set"): a fanned strip of three portrait screens; the hero
 * screen is the app, in the accent color, with a status pill. The gap ring
 * around the hero and the pill are cut out with masks, so the mark is
 * transparent and works on any background, down to 16 px. 512×512 grid.
 */
let maskSeq = 0;
function mark({ ink, accent }) {
  const id = `sl${maskSeq++}`;
  const card = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  return (
    `<defs><mask id="${id}a" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${card(0, 0, 512, 512, 0, "#fff")}${card(156, 52, 200, 408, 52, "#000")}</mask>` +
    `<mask id="${id}b" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">${card(0, 0, 512, 512, 0, "#fff")}${card(226, 96, 60, 18, 9, "#000")}</mask></defs>` +
    `<g mask="url(#${id}a)">${card(56, 132, 150, 268, 34, ink)}${card(306, 132, 150, 268, 34, ink)}</g>` +
    `<g mask="url(#${id}b)">${card(172, 68, 168, 376, 40, accent)}</g>`
  );
}
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const at = (x, y, size, body) => `<g transform="translate(${x} ${y}) scale(${size / 512})">${body}</g>`;
const word = (x, y, size, ink, accent) =>
  `<text x="${x}" y="${y}" font-family="Noto Sans" font-size="${size}" letter-spacing="${-size * 0.03}" fill="${ink}">screen<tspan fill="${accent}">loom</tspan></text>`;
const text = (x, y, size, fill, s, family = "Noto Sans") =>
  `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" fill="${fill}" xml:space="preserve">${s}</text>`;
// resvg shapes a mixed-script line with one font that covers every glyph, so
// Latin next to Arabic would fall back to Naskh's serif Latin. Lay out each
// run as its own <text>, advancing x by the run's measured width.
function runs(x, y, size, fill, parts) {
  let out = "";
  for (const [s, family] of parts) {
    const el = text(x, y, size, fill, s, family);
    out += el;
    const probe = svg(4000, 200, text(0, 100, size, fill, s.replace(/ /g, "\u00a0"), family));
    x += new Resvg(probe, { font: fonts }).getBBox()?.width ?? 0;
    x += s.endsWith(" ") ? size * 0.26 : size * 0.12; // bbox is ink only
  }
  return out;
}

const written = [];
function save(rel, content, { png = false } = {}) {
  const file = path.join(repo, rel);
  fs.writeFileSync(file, content + "\n");
  written.push(rel);
  if (png) {
    const pngFile = file.replace(/\.svg$/, ".png");
    fs.writeFileSync(pngFile, new Resvg(content, { font: fonts }).render().asPng());
    written.push(rel.replace(/\.svg$/, ".png"));
  }
}

for (const [theme, colors] of Object.entries(THEMES)) {
  // App icon: transparent background (the weave gap uses the theme background).
  const icon = svg(512, 512, mark(colors));
  save(`assets/icon-${theme}.svg`, icon, { png: true });
  // Wordmark lockup: mark + "screenloom" + publisher line, transparent.
  const lockup = svg(
    1100,
    240,
    at(8, 24, 192, mark(colors)) +
      word(232, 150, 136, colors.ink, colors.accent) +
      text(238, 212, 34, colors.ink, "by Yovi Labs")
  );
  save(`assets/wordmark-${theme}.svg`, lockup, { png: true });
}

save(
  "assets/listing-banner.svg",
  svg(
    1600,
    900,
    `<rect width="1600" height="900" fill="${MID}"/><circle cx="1420" cy="210" r="480" fill="#16374A"/>` +
      at(110, 140, 400, mark(THEMES.dark)) +
      word(580, 340, 132, PAPER, MINT) +
      text(590, 410, 35, PAPER, "by Yovi Labs") +
      text(590, 520, 30, MUTED, "Capture. Compose. Localize. Export.") +
      text(120, 650, 42, MINT, "Real screens. Store-ready.") +
      runs(120, 800, 23, MUTED, [
        ["App Store · Google Play · English / Français / ", "Noto Sans"],
        ["العربية", "Noto Naskh Arabic"],
        [" · fastlane-ready exports", "Noto Sans"],
      ])
  ),
  { png: true }
);

const previewSvg = svg(
  1600,
  900,
  `<rect width="800" height="900" fill="${PAPER}"/><rect x="800" width="800" height="900" fill="${MID}"/>` +
    at(200, 90, 400, mark(THEMES.light)) +
    at(1000, 90, 400, mark(THEMES.dark)) +
    [0, 800]
      .map((x, i) => {
        const c = i ? THEMES.dark : THEMES.light;
        return word(x + 90, 640, 96, c.ink, c.accent) + text(x + 95, 700, 30, c.accent, "by Yovi Labs") + text(x + 95, 800, 28, c.ink, "Real screens. Store-ready.");
      })
      .join("")
);
fs.writeFileSync(path.join(repo, "assets/brand-preview.png"), new Resvg(previewSvg, { font: fonts }).render().asPng());
written.push("assets/brand-preview.png");

// The skill bundles its own copy of the icons (used as the example logo).
for (const theme of Object.keys(THEMES))
  for (const ext of ["svg", "png"]) {
    fs.copyFileSync(path.join(repo, `assets/icon-${theme}.${ext}`), path.join(skill, `assets/icon-${theme}.${ext}`));
    written.push(`skills/screenloom/assets/icon-${theme}.${ext}`);
  }
console.log(written.join("\n"));
