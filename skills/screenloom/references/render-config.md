# Deterministic screenshot composition

The optional Node helper implements the layout used in this workflow: brand
lockup, feature kicker, large benefit headline, brief support copy and a real
capture in a rounded frame. It fits the actual glyph bounds to the text area,
preserves capture proportions, renders Arabic through the font shaper and
refuses an undisclosed mismatch between marketing locale and app UI language.

## Run

From the installed Screenloom skill directory, install the locked dependencies
and run the example:

```
npm ci --no-audit --no-fund
node scripts/render.cjs examples/all-locales.json --out output/sample
```

`--tools` names the directory containing `node_modules`; it is optional if the
modules are already resolvable from the skill or current project. The helper
does not install software, capture the device or publish to a store.

From another project's working directory, pass the installed skill directory:

```
node /path/to/screenloom/scripts/render.cjs store-artwork.json --out branding/store-v1 --tools /path/to/screenloom
```

Config paths resolve relative to the JSON file. `--out` and `--tools` resolve
relative to the current working directory. Existing nonempty output directories
require `--overwrite`; unrelated files are not deleted. Do not target the source
capture directory. Never include dependency folders in a portable skill bundle.

## Configuration

Start from [the example](../assets/config.example.json). Replace example paths
and copy with this project's actual captures and approved branding.

- `brand.name`: short public wordmark. `brand.logo`: optional local SVG/PNG.
- `brand.colors`: background, primary text (`ink`), supporting text (`muted`)
  and accent, as six-digit hex values. Optional `frame`, `frameBorder`,
  `frameInk`, `frameShine` and `shadow` customize the device treatment.
  Each slide may override these through `colors`.
- `canvas`: output width/height, default 1080/1920. Layout uses relative positions
  and preserves screenshot proportions. Different store dimensions still need
  visual checking; this template is most suitable for portrait marketing cards.
- `fonts.files`: local TTF/OTF files for regular/bold and every required script.
  `fonts.loadSystemFonts` defaults false. Set it true explicitly to use installed
  fonts; do not assume a named font is present. Do not bundle proprietary fonts
  without permission. `fonts.family` is the default text family.
- `locales`: map of locale identifier to `direction`, `fontFamily` and a localized
  `footer`. Locale names become safe output-folder names, e.g. `en`, `ar`, `fr-FR`.
- `locales[locale].appLanguageNotice`: required when any capture in that locale
  uses another app language. It is included visibly in the footer. For example,
  French marketing around an English capture can say *Application en arabe et
  en anglais*. Also disclose available app languages in the first card and About
  copy when this matters to the installation decision.
- `slides`: ordered array of feature cards. Each has a safe `id`, optional
  `colors`, optional shared `crop`, and a `locales` entry for every requested
  locale. Missing translations fail instead of silently disappearing.
- A slide-localized entry requires `capture`, `uiLocale`, `title` (one/two lines)
  and `subtitle` (up to two lines); `kicker` is optional. Its `crop` overrides the
  shared crop. Crops are integer `{left, top, width, height}` rectangles in the
  displayed image (after EXIF orientation), checked against its actual dimensions. Omitting a crop uses
  the complete capture. The original image file is never changed.
- Optional `sourceVersion` and `captureNotes` record build/environment and how
  the displayed state was obtained. Do not put credentials or private user data
  in these fields.

The helper reads only local files. It embeds the logo/capture into a new SVG
composition, then exports flattened RGB PNGs with `sharp` and `@resvg/resvg-js`.
Fonts below minimum readable sizes or lines that cannot fit cause an error.
Font coverage and semantic RTL correctness still require visual inspection.

## Outputs and checks

For each locale: ordered `locale-01-feature.png` files and `preview-locale.png`.
The manifest records output dimensions, locale direction, actual UI language,
original capture hash/crop and PNG hash. Output filenames and manifest order
give the intended upload order, not proof of the store's eventual attachment
order. Numbering supports localization and reordering after asynchronous uploads.

Inspect the previews through the available image-viewing tool; inspect at least
one full-size export per locale and any dense/RTL card. Check the logo, text
shaping, accents, minimum sizes, crop boundaries and contrast. The helper can
bound visible text but cannot decide whether claims or translations are true.

Keep generation configs, captures, final files and submission proof in the
project's own artwork folder when appropriate. This installed skill should stay
project-neutral and should not collect customer data or private source captures.
