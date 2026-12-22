// Poster templates: a flat field in the app's own color, one large headline
// and the capture shown big. Geometry is authored at 1080×1920.
const { assert, f, language } = require("./util.cjs");
const { TextSetter, measureText } = require("./text.cjs");
const { mix } = require("./color.cjs");

const MARGIN = 84;

/** Same contract as composeSlide; `p.colors` are already toned (see toneColors). */
function composePoster(p) {
  const { width: W, height: H } = p.canvas;
  const { design, colors, copy, locale } = p;
  const { template } = design;
  const ts = Math.min(W / 1080, H / 1920);
  const tall = H / W > 2;
  const rtl = locale.direction === "rtl";
  const setter = new TextSetter({ ...p.text, typeScale: ts, width: W, height: H });
  const m = MARGIN * ts;
  const maxWidth = W - 2 * m;
  const [x, anchor] = design.align === "center" ? [W / 2, "middle"] : rtl ? [W - m, "end"] : [m, "start"];
  const notice = language(copy.uiLocale) !== language(p.localeId) ? locale.appLanguageNotice : null;

  // The longest line sets one size for the whole headline. Arabic looks smaller at the same size.
  const track = rtl ? 0 : -0.025;
  const familyOf = (line) => (p.text.pickFamily ? p.text.pickFamily(line) : p.text.family);
  const widest = Math.max(...copy.title.map((line) => measureText(line, familyOf(line), 100, 700, track * 100, p.text.fontOptions, p.text.Resvg).width));
  const wanted = (template === "hero" ? 132 : tall ? 148 : 116) * (rtl ? 1.2 : 1);
  const size = Math.min(wanted, ((maxWidth / ts) * 99.5) / widest);

  // Baseline steps from the top of the copy block, in design px.
  const lines = [];
  if (copy.kicker) lines.push({ text: copy.kicker, label: "kicker", step: 34, size: 34, min: 26, weight: 700, color: colors.muted });
  copy.title.forEach((text, i) =>
    lines.push({ text, label: `title-${i + 1}`, step: size * (i ? (rtl ? 1.36 : 1.08) : rtl ? 0.95 : 0.76) + (copy.kicker && !i ? 40 : 0), size, min: 64, weight: 700, color: colors.ink, track })
  );
  copy.subtitle.forEach((text, i) =>
    lines.push({ text, label: `subtitle-${i + 1}`, step: i ? 60 : rtl ? 116 : 92, size: rtl ? 48 : 42, min: 30, weight: 400, color: colors.muted })
  );
  if (notice) lines.push({ text: notice, label: "notice", step: rtl ? 68 : 60, size: rtl ? 37 : 32, min: 24, weight: 400, color: colors.muted });
  const blockHeight = lines.reduce((sum, line) => sum + line.step, 0) * ts;
  const blockTop = template === "page" ? H - (tall ? 204 : 116) * ts - blockHeight : (tall ? 150 : 112) * ts;
  let y = blockTop;
  const text = lines.map((line) => {
    y += line.step * ts;
    return setter.place(line.text, {
      label: line.label, color: line.color, desired: line.size, min: line.min, maxWidth, weight: line.weight,
      x, y, anchor, letterSpacing: (line.track ?? 0) * line.size * ts,
    }).svg;
  });

  // Capture: `visible` is the part of `box` inside the card.
  let box;
  let radius = 0;
  let frame = "";
  if (template === "page") {
    // The app's page fills the top, edge to edge. A crop's bottom edge always lands on
    // the field, so no row is cut there; a full capture is shown from its top instead.
    const bottom = blockTop - (tall ? 150 : 96) * ts;
    const height = W / p.ratio;
    assert(height >= bottom - 1, `${p.label}: the capture is too short for "page"; use a taller crop or "closeup"`, "E_LAYOUT");
    box = { left: 0, top: p.cropped ? bottom - height : 0, width: W, height, clipBottom: bottom };
  } else if (template === "closeup") {
    const from = y + 88 * ts;
    const room = H - m - from;
    const width = Math.min(W - 96 * ts, room * p.ratio);
    const height = width / p.ratio;
    box = { left: (W - width) / 2, top: from + (room - height) * 0.35, width, height };
    radius = 36 * ts;
  } else {
    // A slim device that runs off the bottom edge.
    const width = 936 * ts;
    const bezel = 16 * ts;
    box = { left: (W - width) / 2, top: y + 100 * ts, width, height: width / p.ratio };
    const shown = (H - box.top) / box.height;
    assert(shown >= 0.5, `${p.label}: only ${Math.round(shown * 100)}% of the capture would show; shorten the copy or crop the capture`, "E_LAYOUT");
    radius = 76 * ts;
    const dark = mix(colors.frame, "#000000", 0.4);
    frame =
      `<filter id="lift" x="-30%" y="-10%" width="160%" height="130%"><feDropShadow dx="0" dy="${f(18 * ts)}" stdDeviation="${f(28 * ts)}" flood-color="${colors.shadow}" flood-opacity=".28"/></filter>` +
      `<rect x="${f(box.left - bezel)}" y="${f(box.top - bezel)}" width="${f(width + 2 * bezel)}" height="${f(box.height + 2 * bezel)}" rx="${f(radius + bezel)}" fill="${dark}" filter="url(#lift)"/>`;
  }
  const visibleTop = Math.max(0, box.top);
  const visibleBottom = Math.min(H, box.clipBottom ?? box.top + box.height);
  assert(visibleBottom - visibleTop >= 480 * ts, `${p.label}: not enough room for the capture (${template}); shorten the copy`, "E_LAYOUT");
  setter.assertClear({ left: box.left, top: visibleTop, right: box.left + box.width, bottom: visibleBottom });

  const field = `<rect width="${W}" height="${H}" fill="${colors.background}"/>`;
  setter.checkContrast(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${field}</svg>`);
  const clipHeight = (box.clipBottom ?? box.top + box.height) - box.top;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs><clipPath id="screen"><rect x="${f(box.left)}" y="${f(box.top)}" width="${f(box.width)}" height="${f(clipHeight)}" rx="${f(radius)}"/></clipPath></defs>
    ${field}${frame}
    <g clip-path="url(#screen)"><image x="${f(box.left)}" y="${f(box.top)}" width="${f(box.width)}" height="${f(box.height)}" preserveAspectRatio="none" xlink:href="data:image/png;base64,${p.capture}"/></g>
    ${text.join("\n")}
    </svg>`;
  return {
    svg,
    screenBox: { left: f(box.left), top: f(box.top), width: f(box.width), height: f(box.height) },
    contrast: setter.contrast,
    textSizes: setter.sizes,
  };
}

module.exports = { composePoster };
