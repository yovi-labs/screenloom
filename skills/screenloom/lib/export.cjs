// Copy a verified render into the folder layout fastlane `supply` (Google
// Play) and `deliver` (App Store) upload from. Files are checked against the
// manifest's SHA-256 first; nothing is uploaded and nothing is deleted.
const fs = require("node:fs/promises");
const path = require("node:path");
const { ScreenloomError, assert, digest, pad2 } = require("./util.cjs");
const { TARGETS } = require("./presets.cjs");
const { LOCALE_ID } = require("./config.cjs");

/** Parse ["en=en-US", "fr=fr-FR"] into a map. */
function parseLocaleMap(pairs = []) {
  const map = {};
  for (const pair of pairs) {
    const [from, to] = String(pair).split("=");
    assert(LOCALE_ID.test(from ?? "") && LOCALE_ID.test(to ?? ""), `Invalid --locale mapping "${pair}" (use en=en-US)`, "E_EXPORT");
    map[from] = to;
  }
  return map;
}

/** Normalize v1 (flat) and v2 (targets) manifests into [{target, platform, folder, languages}]. */
function setsOf(manifest) {
  if (manifest.targets)
    return Object.entries(manifest.targets).map(([id, t]) => ({ id, languages: t.languages, ...platformOf(id, t.store) }));
  return [{ id: "canvas", languages: manifest.languages, ...platformOf("play-phone", "google-play") }];
}
function platformOf(id, store) {
  const preset = TARGETS[id];
  if (preset) return preset.fastlane;
  if (store === "app-store") return { platform: "ios" };
  if (store === "google-play") return { platform: "android", folder: "phoneScreenshots" };
  return { platform: null };
}

/**
 * @param {object} o
 * @param {string} o.from render output directory containing manifest.json
 * @param {string} o.dest fastlane directory (e.g. ./fastlane)
 * @param {Record<string,string>} [o.localeMap] render locale -> store locale
 * @param {boolean} [o.overwrite] replace existing files in dest
 * @param {boolean} [o.dryRun] list the copies without writing
 */
async function exportFastlane({ from, dest, localeMap = {}, overwrite = false, dryRun = false }) {
  const source = path.resolve(from);
  const target = path.resolve(dest);
  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(path.join(source, "manifest.json"), "utf8"));
  } catch (error) {
    throw new ScreenloomError(`Cannot read ${path.join(source, "manifest.json")}: ${error.message}`, "E_EXPORT");
  }
  const storeLocale = (id) => localeMap[id] ?? id;
  const copies = [];
  const skipped = [];
  for (const set of setsOf(manifest)) {
    if (!set.platform) {
      skipped.push(`${set.id}: custom target without store; set "store" on the target to export it`);
      continue;
    }
    for (const [localeId, records] of Object.entries(set.languages)) {
      const loc = storeLocale(localeId);
      records.forEach((record, i) => {
        const n = pad2(i + 1);
        const to =
          set.platform === "android"
            ? path.join(target, "metadata", "android", loc, "images", set.folder, `${n}_${loc}.png`)
            : path.join(target, "screenshots", loc, `${n}_${set.id}_${record.slide}.png`);
        copies.push({ from: record.file, sha256: record.sha256, to });
      });
    }
  }
  for (const [localeId, record] of Object.entries(manifest.featureGraphic ?? {}))
    copies.push({
      from: record.file,
      sha256: record.sha256,
      to: path.join(target, "metadata", "android", storeLocale(localeId), "images", "featureGraphic.png"),
    });
  assert(copies.length, "Nothing to export: the manifest lists no store-targeted files", "E_EXPORT");
  assert(new Set(copies.map((c) => c.to.toLowerCase())).size === copies.length, "Two exports map to the same destination; check --locale mappings", "E_EXPORT");

  // Verify every source before writing anything.
  for (const copy of copies) {
    const file = path.join(source, copy.from);
    let bytes;
    try {
      bytes = await fs.readFile(file);
    } catch {
      throw new ScreenloomError(`Missing export ${copy.from}; re-render before exporting`, "E_EXPORT");
    }
    assert(copy.sha256 && digest(bytes) === copy.sha256, `${copy.from} does not match its manifest hash; re-render before exporting`, "E_EXPORT");
    if (!overwrite)
      await fs.access(copy.to).then(
        () => {
          throw new ScreenloomError(`${copy.to} exists; pass --overwrite to replace fastlane files`, "E_EXPORT");
        },
        () => {}
      );
  }
  if (!dryRun)
    for (const copy of copies) {
      await fs.mkdir(path.dirname(copy.to), { recursive: true });
      await fs.copyFile(path.join(source, copy.from), copy.to, overwrite ? 0 : fs.constants.COPYFILE_EXCL);
    }
  const warnings = [];
  const locales = new Set(copies.map((c) => path.relative(target, c.to).split(path.sep)).map((p) => (p[0] === "screenshots" ? p[1] : p[2])));
  for (const loc of locales)
    if (!loc.includes("-"))
      warnings.push(`Store locale "${loc}" has no region; check it against fastlane's supported codes (many are like en-US or fr-FR; map with --locale ${loc}=<code>).`);
  return {
    dest: target,
    dryRun,
    files: copies.map((c) => path.relative(target, c.to).replace(/\\/g, "/")),
    skipped,
    warnings,
  };
}

module.exports = { exportFastlane, parseLocaleMap };
