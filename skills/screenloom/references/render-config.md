# Deterministic screenshot composition

The optional Node helper implements the layouts used in this workflow: brand
lockup, feature kicker, benefit headline, brief support copy, a real capture
in a device treatment, a footer and an optional app-language notice. It fits
actual glyph bounds to the text area, preserves capture proportions, renders
Arabic through the font shaper, enforces text contrast and refuses an
undisclosed mismatch between marketing locale and app UI language.

## Run

For a standalone skill without this package, respect the project environment
instructions and install the pinned modules once in an isolated folder:

```sh
npm install --prefix .store-tools --no-save --no-package-lock sharp@0.35.5 @resvg/resvg-js@2.6.2
node /path/to/app-store-screenshots/scripts/palette.cjs ../my-app --captures captures --tools .store-tools
node /path/to/app-store-screenshots/scripts/render.cjs store-artwork.json --out branding/store-v1 --tools .store-tools
```

`--tools` names the directory containing `node_modules`; it is optional if the
modules are already resolvable from the skill or current project. Neither
helper installs software, captures the device or publishes to a store.

- `--out` (required) resolves relative to the current working directory. Use a
  fresh directory the first time.
- Existing nonempty output directories require `--overwrite`. Unrelated files
  in the directory are never deleted. Do not target the source capture
  directory.
- `--prune` (combine with `--overwrite`) removes earlier Screenloom numbered
  exports, contact sheets and the old manifest that are not part of the new
  render. Without `--prune`, leftover stale exports stop the run with an error
  instead of being silently mixed with the new set.
- Exports are first written to a hidden `.screenloom-tmp-*` staging folder
  inside `--out`, then moved into place with the manifest last. A failed or
  interrupted render leaves the previous complete set and manifest untouched;
  abandoned staging folders are removed on the next run.
- A `.screenloom.lock` file inside `--out` prevents two renders from writing
  the same directory at once. A second render fails with the lock holder's
  PID/time; delete the lock only if a crashed run left it behind.
- Before replacing any file, the renderer refuses targets whose inode is
  linked to an input (config, fonts, logos or captures), so a hardlink or
  symlink in the output cannot overwrite a source asset even with
  `--overwrite`.

Never include dependency folders in a portable skill bundle.

## Configuration

Start from [the example](../assets/config.example.json) and the sample configs
in `examples/` (`all-locales.json` for English/French/Arabic, single-locale
`en.json`/`fr.json`/`ar.json`, and `variants-en.json` for one card per layout).
Replace example paths and copy with this project's actual captures and
approved branding.

### Brand and palette

- `brand.name`: short public wordmark. `brand.logo`: optional local SVG/PNG
  (per-slide `logo` overrides it, e.g. a light-background variant).
- `brand.colors` is **required** with all four roles as six-digit hex values:
  - `background`: page surface behind the card
  - `ink`: primary text (brand line, first headline line)
  - `muted`: supporting text (subtitle, footer, sequence)
  - `accent`: kicker, second headline line, notice text and highlights
  Extract them from the app itself; see [app-palette.md](app-palette.md).
- `brand.paletteSource`: string or array of strings recording which app
  files/captures/tokens the colors came from. Stored in the manifest.
- Optional derived colors can be overridden with six-digit hex values:
  `frame`, `frameBorder`, `frameInk`, `frameShine`, `shadow`, `accentSoft`
  (notice pill surface) and `divider`. When omitted they are computed from
  the four app roles for the active theme, so no Screenloom colors leak in.

### Design variants

`design` (root, optional) and `slides[].design` (per slide) accept:

| Key | Values | Default |
| --- | --- | --- |
| `template` | `classic`, `spotlight`, `split`, `minimal` | `classic` |
| `theme` | `dark`, `light` | template default |
| `background` | `rings`, `grid`, `glow`, `plain` | template default |
| `device` | `frame`, `bare`, `outline` | template default |
| `align` | `start`, `center` (text column; `start` is right-aligned for RTL) | `start` |
| `notice` | `pill`, `line` | `pill` |

Template defaults:

| `template` | `theme` | `background` | `device` | Layout |
| --- | --- | --- | --- | --- |
| `classic` | `dark` | `rings` | `frame` | Copy block above a framed capture; rings and glow behind it. |
| `spotlight` | `dark` | `glow` | `frame` | Tighter top copy with a stronger accent glow around the capture. |
| `split` | `dark` | `grid` | `frame` | Large capture in the upper area, copy block below it. |
| `minimal` | `light` | `plain` | `bare` | Frameless capture on a plain surface; quiet, editorial. |

A slide's `design` is merged over the root `design`; any key still unset takes
that template's default. `theme` only selects which derived chrome values and
shadow strength to use (and is recorded in the manifest) — every color still
comes from `brand.colors` or the slide's `colors`. Slide `colors` must be a
complete four-role palette for that card (for example the app's light theme on
one light card). The dark and minimal-light treatments are layout choices, not
fixed color sets.

### Canvas, fonts and locales

- `canvas`: output width/height, default 1080/1920; portrait only, 320–8192 px
  per side, height greater than width. Layout uses relative positions and
  preserves screenshot proportions. Check the destination store's current
  requirements before export.
- `fonts.files`: local TTF/OTF files covering regular and bold weights for
  every required script. `fonts.loadSystemFonts` defaults false; set it true
  explicitly only after confirming the named fonts are installed. Do not
  bundle proprietary fonts without permission. `fonts.family` is the default
  text family when a locale does not set `fontFamily`.
- `locales`: map of locale identifier (safe folder name, e.g. `en`, `ar`,
  `fr-FR`) to `direction` (`ltr`/`rtl`), `fontFamily` and a localized
  `footer`. 1–40 locales per run.
- `locales[locale].appLanguageNotice`: required whenever any capture in that
  locale uses another app language. It is included visibly in the footer (in
  the notice pill or line). For example, French marketing around an English
  capture can say *Application en anglais uniquement*. Also disclose available
  app languages in the first card and About copy when this matters to the
  installation decision.

### Slides and copy

- `slides`: ordered 1–20 cards. Each has a safe `id`, an optional `design`,
  an optional `logo`, an optional complete `colors` palette, an optional shared
  `crop`, and a `locales` entry for every requested locale. Missing
  translations fail instead of silently disappearing.
- Each `locales[localeId]` entry requires `capture` (local path, relative to
  the config), `uiLocale` (the app language in that capture), `title` (one or
  two lines) and `subtitle` (up to two lines); `kicker` is an optional single
  line. A slide-localized entry may also set its own `crop`. Use separate
  strings for lines; `\n` inside one string is rejected.
- Crops are integer `{left, top, width, height}` rectangles in the displayed
  image (after EXIF orientation), checked against actual capture dimensions.
  Omitting a crop displays the complete capture. The original image file is
  never changed; only RGB PNG/JPEG/WebP inputs are normalized via sharp.
- Optional `sourceVersion` and `captureNotes` record build/environment and how
  the displayed state was obtained. Do not put credentials or private user
  data in these fields.

## Layout and readability checks

The helper reads only local files. It embeds the logo/captures into a new SVG
composition and exports flattened RGB PNGs with `sharp` and
`@resvg/resvg-js`. Before writing anything it checks:

- **Width and minimum sizes**: each line must fit the 920 px-wide text column
  at its design size or scale down to a minimum readable size (headline 64 px,
  subtitle 26 px, kicker 20 px, brand 24 px, sequence 20 px, footer 16 px,
  notice 17 px). Text that still does not fit fails with a message to shorten
  the copy.
- **Canvas bounds and collisions**: every text baseline/bbox must stay inside
  the canvas, and copy must not overlap the screenshot's outer device area.
  There must be enough vertical room for a capture (at least 240 scaled px
  tall).
- **Contrast**: each text line's measured contrast against its actual
  background must reach 3:1 for large text (≥24 px, or bold ≥18.66 px) and
  4.5:1 for regular text. Failures name the line, colors and ratio, and
  suggest re-running `scripts/palette.cjs`. The manifest records every
  measured pair.
- **Language disclosure**: mismatched `uiLocale` without `appLanguageNotice`
  fails, and the notice is drawn above the footer.

Font coverage and semantic RTL correctness still require visual inspection.
The manifest rows for `contrast` are `{label, fg, bg, ratio, required, size}`;
`palette` records the four roles used for that card.

## Outputs and checks

For each locale: ordered `locale-01-feature.png` files and
`preview-locale.png` (a contact sheet of all cards at 300 px wide, on a neutral
`#ECEFF2` sheet). `manifest.json` records output `dimensions`,
`generatedAt`, `sourceVersion`, `captureNotes`, `paletteSource` (from
`brand.paletteSource`), `captureOrientationNormalized` and `languages` — one
array per locale of records with `file`, `slide`, resolved `design`,
`direction`, `uiLocale`, `title`, `subtitle`, `source` (relative to the config),
`sourceDimensions`, `sourceSha256`, `crop`, `screenBox`, `palette`, `contrast`,
`textSizes` and `sha256`.

Output filenames and manifest order give the intended upload order, not proof
of the store's eventual attachment order. Numbering supports localization and
reordering after asynchronous uploads.

Inspect the previews through the available image-viewing tool; inspect at
least one full-size export per locale and every distinct template/theme,
including dense and RTL cards. Check the logo, text shaping, accents, minimum
sizes, crop boundaries, contrast and that the palette really matches the app.
The helper can bound visible text and enforce measured contrast, but it cannot
decide whether claims or translations are true.

Keep generation configs, captures, final files and submission proof in the
project's own artwork folder when appropriate. This installed skill should
stay project-neutral and should not collect customer data or private source
captures.
