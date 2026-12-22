# CLI and API reference

All commands: `node scripts/screenloom.cjs <command> [options]` from the
skill folder (or by absolute path from anywhere). Paths in a config resolve
relative to the config file; `--out`, `--dest` and `--config` resolve relative
to the current directory.

| Exit | Meaning |
| --- | --- |
| 0 | success |
| 1 | failure; stderr is `error[CODE]: message` |
| 2 | usage error (`E_USAGE`) |

Global: `--tools <dir>` points at a directory whose `node_modules` holds
`sharp` and `@resvg/resvg-js` (when the skill's own `npm ci` is not used).
Set `SCREENLOOM_DEBUG=1` to print stack traces for unexpected errors.

## doctor

```sh
node scripts/screenloom.cjs doctor [--json]
```

Checks the Node version (22 or newer), that sharp and resvg load and render,
and that the bundled fonts parse. Writes nothing.

## palette

```sh
node scripts/screenloom.cjs palette <project> [--captures <file-or-dir>]... [--out report.json] [--json]
```

Scans local source files (CSS, Tailwind/JSON tokens, JS/TS, Dart, Swift,
Kotlin/Java, Android XML, plists, SVG) and up to 24 captures. It suggests
`brand.colors`, `paletteSource` and a starting `design`, with contrast ratios
and the reasoning for each role. Read-only. Details:
[app-palette.md](app-palette.md).

## init

```sh
node scripts/screenloom.cjs init <project> --captures <dir> --config <file>
    [--locales en,fr,ar] [--targets play-phone,ios-6.9] [--name "App"] [--force]
```

Writes a starter config with:

- one slide per capture, ordered by filename (`01-home.png`, `02-…` sets the order)
- the scanned palette
- the bundled Noto fonts
- `rtl` direction for RTL languages
- `TODO` copy, `uiLocale` and provenance fields

The renderer refuses `TODO`, `TBD`, `FIXME` and "lorem ipsum", so placeholders
cannot ship. `init` refuses to replace an existing config unless you pass
`--force`.

## validate

```sh
node scripts/screenloom.cjs validate <config> [--target <id>]...
```

Runs the full pipeline (plan, glyph check, layout and contrast for every card,
target and locale, plus the feature graphic) without rasterizing or writing.
It prints the files that would be written, `tightestContrastMargin` (lowest
ratio ÷ required; 1.0 means at the threshold), the smallest fitted headline
size and any warnings (glyph fallback, no bold font, more cards than a store accepts). A config that validates will render.

## render

```sh
node scripts/screenloom.cjs render <config> --out <dir> [--target <id>]... [--overwrite [--prune]]
```

`--target` overrides `config.targets` (repeatable; preset ids only on the CLI).
Output layout:

```
<out>/
  manifest.json
  feature-graphic-<locale>.png              when featureGraphic is set
  <locale>/<locale>-NN-<slide>.png          no targets (v1 canvas)
  preview-<locale>.png
  <target>/<locale>/<locale>-NN-<slide>.png with targets
  <target>/preview-<locale>.png
```

The output folder is protected:

- Nonempty output needs `--overwrite`. Files Screenloom does not own are never touched.
- Earlier exports that are no longer in the set block the run unless you add `--prune`.
  A capture the config uses is never pruned, even inside the output folder.
- `.screenloom.lock` blocks a concurrent run. Delete it only after a crash.
- A failed run leaves the previous complete set and its manifest untouched.
- An output linked to any input (hardlink or symlink) is refused.

Set `SOURCE_DATE_EPOCH` for a reproducible `generatedAt`.

## export

```sh
node scripts/screenloom.cjs export <render-dir> --to fastlane [--dest fastlane]
    [--locale en=en-US]... [--overwrite] [--dry-run]
```

| Source | Destination |
| --- | --- |
| Play targets (and a 1080×1920 v1 canvas) | `metadata/android/<loc>/images/phoneScreenshots/NN_<loc>.png` (`tenInchScreenshots` for `play-tablet`) |
| Feature graphic | `metadata/android/<loc>/images/featureGraphic.png` |
| App Store targets | `screenshots/<loc>/NN_<target>_<slide>.png` (`deliver` detects the device from the pixel size) |

Before writing anything, every file is re-hashed against the manifest. A
missing or changed file stops the export. Existing destinations need
`--overwrite`. Nothing is deleted or uploaded. Custom targets export only when
they set `store`, and a v1 canvas of any other size is refused because its store
is unknown. More than 8 Play or 10 App Store screenshots per device type is
refused. Images already in a destination folder that are not part of the export
are listed in `warnings`, because fastlane would upload them too.

## targets

```sh
node scripts/screenloom.cjs targets
```

Lists presets and sizes. See [store-targets.md](store-targets.md).

## Programmatic API

```js
const sl = require("/path/to/screenloom/lib/index.cjs");
await sl.validateConfig({ configPath });                  // dry run report
await sl.renderConfig({ configPath, outDirectory, overwrite, prune, targets });
await sl.exportFastlane({ from, dest, localeMap: sl.parseLocaleMap(["en=en-US"]) });
await sl.initConfig({ project, captures, out, locales, targets });
await sl.suggestPalette(null, projectDir, [capturesDir]);
await sl.doctor();
// errors: instanceof sl.ScreenloomError, with .code
```

`scripts/render.cjs` and `scripts/palette.cjs` remain as v1-compatible
entry points (`node scripts/render.cjs config.json --out dir`).
