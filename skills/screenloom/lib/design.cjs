// Design vocabulary (templates, themes, treatments) and palette derivation.
// Every derived chrome color is computed from the app's own four roles.
const { assert, isObject } = require("./util.cjs");
const { HEX, mix } = require("./color.cjs");

const OPTIONS = {
  template: ["classic", "spotlight", "split", "minimal"],
  theme: ["dark", "light"],
  background: ["rings", "grid", "glow", "plain"],
  device: ["frame", "bare", "outline"],
  align: ["start", "center"],
  notice: ["pill", "line"],
};
const TEMPLATE_DEFAULTS = {
  classic: { theme: "dark", background: "rings", device: "frame" },
  spotlight: { theme: "dark", background: "glow", device: "frame" },
  split: { theme: "dark", background: "grid", device: "frame" },
  minimal: { theme: "light", background: "plain", device: "bare" },
};
const ROLES = ["background", "ink", "muted", "accent"];
const DERIVED = ["frame", "frameBorder", "frameInk", "frameShine", "shadow", "accentSoft", "divider"];

function validateDesign(design, label) {
  if (design === undefined) return;
  assert(isObject(design), `${label}: design must be an object`);
  const allowed = Object.keys(OPTIONS);
  for (const key of Object.keys(design))
    assert(allowed.includes(key), `${label}: unknown design option "${key}" (use ${allowed.join(", ")})`);
  for (const [key, values] of Object.entries(OPTIONS))
    if (design[key] !== undefined)
      assert(
        values.includes(design[key]),
        `${label}: design.${key} must be ${values.length === 2 ? values.join(" or ") : `one of ${values.join(", ")}`}`
      );
}
/** Slide design is merged over the root design, then template defaults fill gaps. */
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
function validateColors(raw, label) {
  assert(
    isObject(raw),
    `${label}: colors must be an object with background, ink, muted and accent six-digit hex values`
  );
  for (const key of ROLES)
    assert(
      typeof raw[key] === "string" && HEX.test(raw[key]),
      `${label}.${key} is required as a six-digit hex value (extract the app palette with: screenloom palette)`
    );
  for (const [key, value] of Object.entries(raw)) {
    assert(ROLES.includes(key) || DERIVED.includes(key), `${label}.${key}: unknown color role (use ${[...ROLES, ...DERIVED].join(", ")})`);
    assert(HEX.test(value), `${label}.${key}: use a six-digit hex color`);
  }
}
/** Four app roles + optional overrides -> full chrome palette for a theme. */
function resolveColors(raw, theme) {
  const dark = theme === "dark";
  const { background, ink, accent } = raw;
  const frame = raw.frame ?? (dark ? mix(background, "#070B10", 0.72) : mix(ink, "#070B10", 0.72));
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
    accentSoft: raw.accentSoft ?? (dark ? mix(background, "#000000", 0.3) : mix(background, "#FFFFFF", 0.45)),
    divider: raw.divider ?? mix(background, ink, 0.15),
  };
  for (const [key, value] of Object.entries(colors)) assert(HEX.test(value), `Use a six-digit hex color for ${key}`);
  return colors;
}

module.exports = { OPTIONS, TEMPLATE_DEFAULTS, ROLES, DERIVED, validateDesign, resolveDesign, validateColors, resolveColors };
