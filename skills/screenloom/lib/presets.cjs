// Store export targets. Sizes were checked against Apple's App Store Connect
// "Screenshot specifications" and Google Play "Preview assets" help pages in
// December 2026. Stores change these: re-check the live pages before
// submitting, and add a custom { id, width, height } target when needed.
const { assert, isObject } = require("./util.cjs");

const TARGETS = {
  "play-phone": {
    store: "google-play",
    label: "Google Play phone (9:16, promotion-eligible minimum)",
    width: 1080,
    height: 1920,
    fastlane: { platform: "android", folder: "phoneScreenshots" },
  },
  "play-tablet": {
    store: "google-play",
    label: "Google Play tablet / Chromebook (9:16, sides 1080–7680)",
    width: 1440,
    height: 2560,
    fastlane: { platform: "android", folder: "tenInchScreenshots" },
  },
  "ios-6.9": {
    store: "app-store",
    label: 'Apple iPhone 6.9" display',
    width: 1320,
    height: 2868,
    fastlane: { platform: "ios" },
  },
  "ios-6.5": {
    store: "app-store",
    label: 'Apple iPhone 6.5" display',
    width: 1284,
    height: 2778,
    fastlane: { platform: "ios" },
  },
  "ipad-13": {
    store: "app-store",
    label: 'Apple iPad 13" display',
    width: 2064,
    height: 2752,
    fastlane: { platform: "ios" },
  },
};
/** Most screenshots each store accepts per device type and locale. */
const STORE_LIMITS = { "google-play": 8, "app-store": 10 };
const FEATURE_GRAPHIC = { width: 1024, height: 500 };
const TARGET_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;

function checkPortrait(width, height, label) {
  assert(
    Number.isInteger(width) &&
      Number.isInteger(height) &&
      width >= 320 &&
      height >= 480 &&
      width <= 8192 &&
      height <= 8192 &&
      height > width,
    `${label}: this template needs a portrait canvas between 320 and 8192 pixels per side, with height greater than width`
  );
}

/**
 * Resolve the render targets.
 * - No `targets` (v1 configs): one implicit target from `canvas` (default
 *   1080×1920); exports keep the flat v1 layout `<locale>/<file>.png`.
 * - `targets` (or --target): each target renders into `<target-id>/…`.
 * Entries are preset ids or `{ id, width, height }` custom canvases.
 */
function resolveTargets(config, override) {
  const list = override?.length ? override : config.targets;
  if (list === undefined) {
    const width = config.canvas?.width ?? 1080;
    const height = config.canvas?.height ?? 1920;
    checkPortrait(width, height, "canvas");
    return { nested: false, targets: [{ id: "canvas", store: null, label: "Custom canvas", width, height }] };
  }
  assert(
    Array.isArray(list) && list.length > 0 && list.length <= 12,
    `targets must be a nonempty array of preset ids (${Object.keys(TARGETS).join(", ")}) or {id,width,height}`
  );
  const targets = list.map((entry) => {
    if (typeof entry === "string") {
      const preset = TARGETS[entry];
      assert(preset, `Unknown target "${entry}" (use ${Object.keys(TARGETS).join(", ")} or {id,width,height})`);
      return { id: entry, ...preset };
    }
    assert(isObject(entry) && TARGET_ID.test(entry.id ?? ""), "Custom targets need a safe lowercase id, width and height");
    assert(!TARGETS[entry.id], `Custom target id "${entry.id}" shadows a preset; choose another id`);
    checkPortrait(entry.width, entry.height, `target ${entry.id}`);
    return { id: entry.id, store: entry.store ?? null, label: entry.label ?? "Custom target", width: entry.width, height: entry.height };
  });
  assert(new Set(targets.map((t) => t.id)).size === targets.length, "Target ids must be unique");
  return { nested: true, targets };
}

module.exports = { TARGETS, STORE_LIMITS, FEATURE_GRAPHIC, resolveTargets, checkPortrait };
