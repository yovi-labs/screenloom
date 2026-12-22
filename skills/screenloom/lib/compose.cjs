// Compose one store card: chrome, copy, capture, footer and notice -> SVG.
// Pure with respect to the filesystem: inputs are buffers, output is a string
// plus a report. Layout strategies live in LAYOUTS, one per template.
const { assert, f, pad2, language } = require("./util.cjs");
const { TextSetter } = require("./text.cjs");
const { backgroundLayers, deviceLayers, shadowFilter } = require("./layers.cjs");

const MIN_CAPTURE_HEIGHT = 240;

/**
 * Template layout strategies. Each places kicker/title/subtitle through `ctx`
 * and returns where the capture box starts and how tall it may be.
 * All numbers are design px at 1080×1920; ctx scales them.
 */
const LAYOUTS = {
  spotlight(ctx) {
    const { sy, ts, rtl, copy } = ctx;
    ctx.kicker(190 * sy);
    ctx.title(270 * sy, rtl ? 78 : 70, rtl ? 1.24 : 1.12);
    ctx.subtitle(ctx.lastTitleBaseline + 58 * ts, rtl ? 33 : 31, 1.3);
    const screenTop = Math.max(
      430 * sy,
      (copy.subtitle.length ? ctx.lastSubtitleBaseline : ctx.lastTitleBaseline) + 50 * ts
    );
    return { screenTop, boxHeight: ctx.contentBottom - ctx.devicePad - screenTop };
  },
  split(ctx) {
    const { sy, ts, rtl, copy, hasNotice, design, footerTop, pillTop } = ctx;
    const titleSize = rtl ? 84 : 78;
    const subtitleSize = rtl ? 34 : 33;
    const subtitleLead = subtitleSize * 1.3 * ts;
    const titleLead = titleSize * (rtl ? 1.24 : 1.14) * ts;
    let bottom = hasNotice
      ? design.notice === "line"
        ? footerTop - 66 * ts
        : pillTop - 26 * ts
      : footerTop - 40 * ts;
    if (copy.subtitle.length) {
      ctx.lastSubtitleBaseline = bottom;
      const firstSub = bottom - (copy.subtitle.length - 1) * subtitleLead;
      bottom = firstSub - 54 * ts;
    } else {
      bottom -= 6 * ts;
    }
    ctx.lastTitleBaseline = bottom;
    const firstTitle = bottom - (copy.title.length - 1) * titleLead;
    const kickerY = firstTitle - 76 * ts;
    ctx.kicker(kickerY);
    ctx.title(firstTitle, titleSize, rtl ? 1.24 : 1.14);
    if (copy.subtitle.length) ctx.subtitle(ctx.lastTitleBaseline + 54 * ts, subtitleSize, 1.3);
    const screenTop = 156 * sy;
    return { screenTop, boxHeight: Math.min(1400 * ts, kickerY - 64 * ts - ctx.devicePad - screenTop) };
  },
  // classic and minimal share geometry; minimal differs by defaults and treatment.
  classic(ctx) {
    const { sy, ts, rtl, copy } = ctx;
    ctx.kicker(196 * sy);
    ctx.title(312 * sy, rtl ? 100 : 94, rtl ? 1.24 : 1.14);
    ctx.subtitle(ctx.lastTitleBaseline + 62 * ts, rtl ? 34 : 33, 1.3);
    const screenTop = Math.max(
      590 * sy,
      (copy.subtitle.length ? ctx.lastSubtitleBaseline : ctx.lastTitleBaseline) + 56 * ts
    );
    return { screenTop, boxHeight: ctx.contentBottom - ctx.devicePad - screenTop };
  },
};
LAYOUTS.minimal = LAYOUTS.classic;

/**
 * @param {object} p
 * @param {{width:number,height:number}} p.canvas
 * @param {object} p.design resolved design
 * @param {object} p.colors resolved colors
 * @param {object} p.copy slide copy for this locale
 * @param {object} p.locale locale settings
 * @param {string} p.localeId
 * @param {string} p.brandName
 * @param {string|null} p.logo base64 PNG
 * @param {string} p.capture base64 PNG of the (cropped) capture
 * @param {number} p.ratio capture width / height
 * @param {number} p.index 0-based slide index
 * @param {number} p.count slide count
 * @param {string} p.label "<slide>/<locale>" for messages
 * @param {object} p.text {Resvg, fontOptions, family}
 * @returns {{svg: string, screenBox: object, contrast: object[], textSizes: object[]}}
 */
function composeSlide(p) {
  const { width, height } = p.canvas;
  const { design, colors, copy, locale, localeId } = p;
  const sx = width / 1080;
  const sy = height / 1920;
  const ts = Math.min(sx, sy);
  const rtl = locale.direction === "rtl";
  const setter = new TextSetter({ ...p.text, typeScale: ts, width, height });
  const place = (text, opts) => setter.place(text, opts);

  const hasNotice = language(copy.uiLocale) !== language(localeId);
  const textArea =
    design.align === "center"
      ? { x: width / 2, anchor: "middle" }
      : rtl
        ? { x: 1000 * sx, anchor: "end" }
        : { x: 80 * sx, anchor: "start" };
  const maxTextWidth = 920 * sx;

  // ----- shared chrome geometry -----
  const footerSize = 20;
  const footerY = height - 32 * ts;
  const footerTop = footerY - footerSize * ts;
  const pillH = 52 * ts;
  const pillBottom = footerTop - 14 * ts;
  const pillTop = pillBottom - pillH;
  const contentBottom = hasNotice
    ? design.notice === "line"
      ? footerTop - 60 * ts
      : pillTop - 18 * ts
    : footerTop - 16 * ts;
  const devicePad = (design.device === "frame" ? 18 : design.device === "outline" ? 6 : 0) * ts;

  // ----- brand lockup, sequence, divider -----
  let chrome = p.logo
    ? `<image x="${f(72 * sx)}" y="${f(54 * sy)}" width="${f(78 * ts)}" height="${f(
        78 * ts
      )}" xlink:href="data:image/png;base64,${p.logo}"/>`
    : "";
  const brandLine = place(p.brandName, {
    label: "brand", color: colors.ink, desired: 39, min: 24, maxWidth: 650 * sx, weight: 700,
    x: (p.logo ? 173 : 80) * sx, y: 105 * sy, anchor: "start",
  });
  if (brandLine) chrome += brandLine.svg;
  const sequence = place(`${pad2(p.index + 1)} / ${pad2(p.count)}`, {
    label: "sequence", color: colors.muted, desired: 25, min: 20, maxWidth: 150 * sx, weight: 400,
    x: 1000 * sx, y: 104 * sy, anchor: "end",
  });
  if (sequence) chrome += sequence.svg;
  chrome += `<path d="M${f(80 * sx)} ${f(150 * sy)}H${f(1000 * sx)}" stroke="${colors.divider}" stroke-width="${f(1.5 * sx)}"/>`;

  // ----- copy, placed by the template strategy -----
  const textSvg = [];
  const ctx = {
    sy, ts, rtl, copy, design, hasNotice, footerTop, pillTop, contentBottom, devicePad,
    lastTitleBaseline: 0,
    lastSubtitleBaseline: 0,
    kicker(y) {
      if (!copy.kicker) return;
      textSvg.push(
        place(copy.kicker, {
          label: "kicker", color: colors.accent, desired: rtl ? 30 : 26, min: 20, maxWidth: maxTextWidth,
          weight: 700, x: textArea.x, y, anchor: textArea.anchor, letterSpacing: rtl ? 0 : 1.2 * ts,
        }).svg
      );
    },
    title(baseY, size, leading) {
      let y = baseY;
      let perLine = size * ts;
      copy.title.forEach((line, i) => {
        if (i > 0) y += perLine * leading;
        const placed = place(line, {
          label: `title-${i + 1}`, color: i ? colors.accent : colors.ink, desired: size, min: 64,
          maxWidth: maxTextWidth, weight: 700, x: textArea.x, y, anchor: textArea.anchor,
        });
        textSvg.push(placed.svg);
        perLine = placed.size;
        ctx.lastTitleBaseline = y;
      });
    },
    subtitle(baseY, size, gap) {
      let y = baseY;
      copy.subtitle.forEach((line, i) => {
        const placed = place(line, {
          label: `subtitle-${i + 1}`, color: colors.muted, desired: size, min: 26,
          maxWidth: maxTextWidth, weight: 400, x: textArea.x, y, anchor: textArea.anchor,
        });
        textSvg.push(placed.svg);
        ctx.lastSubtitleBaseline = y;
        y += placed.size * gap;
      });
    },
  };
  const { screenTop, boxHeight } = LAYOUTS[design.template](ctx);
  assert(
    boxHeight >= MIN_CAPTURE_HEIGHT * ts,
    `${p.label}: not enough vertical room for the screenshot (${design.template}); shorten the copy or use fewer lines`,
    "E_LAYOUT"
  );

  // ----- capture box: preserve the capture's proportions exactly -----
  const screenW = Math.min(800 * sx, boxHeight * p.ratio);
  const screenH = screenW / p.ratio;
  const screenX = (width - screenW) / 2;
  const screenY = screenTop;
  setter.assertClear({
    left: screenX - devicePad,
    top: screenY - devicePad,
    right: screenX + screenW + devicePad,
    bottom: screenY + screenH + devicePad,
  });

  // ----- footer and app-language notice -----
  const footerSvg = place(locale.footer, {
    label: "footer", color: colors.muted, desired: footerSize, min: 16, maxWidth: 940 * sx, weight: 400,
    x: width / 2, y: footerY, anchor: "middle",
  }).svg;
  let noticeSvg = "";
  if (hasNotice) {
    const notice = place(locale.appLanguageNotice, {
      label: "notice", color: colors.accent, contrastBg: design.notice === "pill" ? colors.accentSoft : undefined, desired: 22, min: 17,
      maxWidth: 880 * sx, weight: 700, x: width / 2,
      y: design.notice === "line" ? pillBottom - 10 * ts : pillTop + pillH / 2 + 8 * ts,
      anchor: "middle",
    });
    noticeSvg = notice.svg;
    if (design.notice === "pill") {
      const pillW = Math.min(940 * sx, notice.width + 52 * ts);
      noticeSvg =
        `<rect x="${f((width - pillW) / 2)}" y="${f(pillTop)}" width="${f(pillW)}" height="${f(pillH)}" rx="${f(
          pillH / 2
        )}" fill="${colors.accentSoft}" stroke="${colors.accent}" stroke-opacity=".5" stroke-width="${f(1.5 * ts)}"/>` +
        notice.svg;
    }
  }

  const background = backgroundLayers(design, colors, width, height, sx, sy);
  setter.checkContrast(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>${background.defs}</defs>${background.body}</svg>`
  );
  const device = deviceLayers(design, colors, { screenX, screenY, screenW, screenH }, p.capture, sx, sy, ts);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
        <defs>${background.defs}${device.defs}${shadowFilter(colors, design.theme, sx, sy)}</defs>
        ${background.body}
        ${chrome}
        ${textSvg.join("\n")}
        ${device.body}
        ${footerSvg}
        ${noticeSvg}
        </svg>`;
  return {
    svg,
    screenBox: { left: f(screenX), top: f(screenY), width: f(screenW), height: f(screenH) },
    contrast: setter.contrast,
    textSizes: setter.sizes,
  };
}

module.exports = { composeSlide, LAYOUTS };
