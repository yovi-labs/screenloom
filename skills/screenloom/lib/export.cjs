// Copy a verified render into the folder layout fastlane `supply` (Google
// Play) and `deliver` (App Store) upload from. Files are checked against the
// manifest's SHA-256 first; nothing is uploaded and nothing is deleted.
const fs = require("node:fs/promises");
const path = require("node:path");
const { ScreenloomError, assert, digest, pad2, posix } = require("./util.cjs");
const { TARGETS, STORE_LIMITS } = require("./presets.cjs");
const { LOCALE_ID } = require("./config.cjs");

const IMAGE = /\.(png|jpe?g)$/i;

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
  // A v1 canvas names no store, so only the exact Play phone size is safe to place.
  const { width, height, store, fastlane } = TARGETS["play-phone"];
  const [w, h] = manifest.dimensions ?? [];
  return [{ id: `canvas ${w}×${h}`, languages: manifest.languages, ...(w === width && h === height ? { store, ...fastlane } : {}) }];
}
function platformOf(id, store) {
  const preset = TARGETS[id];
  if (preset) return { store: preset.store, ...preset.fastlane };
  if (store === "app-store") return { store, platform: "ios" };
  if (store === "google-play") return { store, platform: "android", folder: "phoneScreenshots" };
  return {};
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
      skipped.push(`${set.id}: no store is set; use a preset in "targets", or a custom target with "store"`);
      continue;
    }
    for (const [localeId, records] of Object.entries(set.languages)) {
      const loc = storeLocale(localeId);
      const limit = STORE_LIMITS[set.store];
      assert(records.length <= limit, `${set.id}/${localeId}: ${records.length} screenshots, but the store accepts at most ${limit} per device type; render fewer slides`, "E_EXPORT");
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
  assert(copies.length, `Nothing to export: the manifest lists no store-targeted files${skipped.length ? ` (${skipped.join("; ")})` : ""}`, "E_EXPORT");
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
  // fastlane uploads whole folders, so files this export did not write would go live too.
  const written = new Set(copies.map((c) => c.to.toLowerCase()));
  for (const dir of new Set(copies.filter((c) => !c.to.endsWith("featureGraphic.png")).map((c) => path.dirname(c.to)))) {
    const extra = (await fs.readdir(dir).catch(() => [])).filter((name) => IMAGE.test(name) && !written.has(path.join(dir, name).toLowerCase()));
    if (extra.length)
      warnings.push(`${posix(path.relative(target, dir))} also contains ${extra.join(", ")}, not part of this export. fastlane would upload them too; delete them if they are old.`);
  }
  const locales = new Set(copies.map((c) => path.relative(target, c.to).split(path.sep)).map((p) => (p[0] === "screenshots" ? p[1] : p[2])));
  for (const loc of locales)
    if (!loc.includes("-"))
      warnings.push(`Store locale "${loc}" has no region; check it against fastlane's supported codes (many are like en-US or fr-FR; map with --locale ${loc}=<code>).`);
  return {
    dest: target,
    dryRun,
    files: copies.map((c) => posix(path.relative(target, c.to))),
    skipped,
    warnings,
  };
}

module.exports = { exportFastlane, parseLocaleMap };
