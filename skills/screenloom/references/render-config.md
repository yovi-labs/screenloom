# Render configuration

The renderer composes each card from a benefit headline, short support copy, a
real capture and, when needed, an app-language notice, on a color made from the
app's palette. The framed templates add a brand lockup, a counter and a footer.
It fits real glyph bounds to
the text column, keeps the capture's proportions, shapes Arabic and other RTL
scripts through the font shaper, enforces text contrast and glyph coverage,
and refuses a UI-language mismatch that is not disclosed on the card.

Structure is defined by [the JSON Schema](../schema/screenloom.schema.json).
Add `"$schema"` to a config for editor autocomplete. Commands and outputs are
in [cli.md](cli.md), and store sizes in [store-targets.md](store-targets.md).

## Run

```sh
node scripts/screenloom.cjs validate store-art/screenloom.json
node scripts/screenloom.cjs render store-art/screenloom.json --out store-art/v1
```

If the skill's own `npm ci` cannot be used, install the pinned modules once in
an isolated folder and pass `--tools`:

```sh
npm install --prefix .store-tools --no-save --no-package-lock sharp@0.35.5 @resvg/resvg-js@2.6.2
node /path/to/screenloom/scripts/screenloom.cjs render store-art.json --out store-art/v1 --tools .store-tools
```

The renderer never installs software, captures a device or publishes to a
store. Output safety (staging, locking, `--overwrite`, `--prune`, the
hardlink guard) is described in [cli.md](cli.md#render). Never include
dependency folders in a portable skill bundle.

## Configuration

Start from [the example](../assets/config.example.json) and the sample configs
in `examples/` (`all-locales.json` for English/French/Arabic, single-locale
`en.json`/`fr.json`/`ar.json`, and `variants-en.json` for the four framed layouts).
Replace example paths and copy with this project's actual captures and
approved branding.

### Brand and palette

- `brand.name`: short public wordmark. `brand.logo`: optional local SVG/PNG
  (per-slide `logo` overrides it, e.g. a light-background variant).
- `brand.colors` is **required** with all four roles as six-digit hex values:
  - `background`: page surface behind the card
  - `ink`: primary text (brand line, first headline line)
  - `muted`: supporting text (subtitle, footer, sequence)
  - `accent`: the app's brand/action color. `tint` and `deep` cards are made from
    it; framed templates use it for the kicker, second headline line and notice
  Extract them from the app itself; see [app-palette.md](app-palette.md).
- `brand.paletteSource`: string or array of strings recording which app
  files/captures/tokens the colors came from. Stored in the manifest.
- Optional derived colors can be overridden with six-digit hex values:
  `frame`, `frameBorder`, `frameInk`, `frameShine`, `shadow`, `accentSoft`
  (notice pill surface) and `divider`. When omitted they are computed from
  the four app roles, so no Screenloom colors leak in.

### Design variants

`design` (root, optional) and `slides[].design` (per slide) accept:

| Key | Values | Default |
| --- | --- | --- |
| `template` | `hero`, `page`, `closeup`, `classic`, `spotlight`, `split`, `minimal` | `classic` |
| `tone` | `tint`, `deep`, `base` (`hero`, `page`, `closeup` only) | `tint` |
| `theme` | `dark`, `light` | template default |
| `background` | `rings`, `grid`, `glow`, `plain` | template default |
| `device` | `frame`, `bare`, `outline` | template default |
| `align` | `start`, `center` (text column; `start` is right-aligned for RTL) | `start` |
| `notice` | `pill`, `line` | `pill` |

`init` writes `hero`, `page` and `closeup`. They use only `tone` and `align`:

| `template` | Layout | Capture |
| --- | --- | --- |
| `hero` | Headline above a large phone that runs off the bottom edge. | A full screen. At least half of it must fit. |
| `page` | The app's screen edge to edge on top, headline below. | A tall crop. Its bottom edge lands on the card color; extra height runs off the top. Without a crop, the screen starts at the top and is cut wherever the headline begins. |
| `closeup` | Headline above one enlarged part of the app. | A crop of one panel. |

| `tone` | Card color |
| --- | --- |
| `tint` | The app's background with a wash of its accent. |
| `deep` | The app's exact accent. Text is the app's light or dark color, whichever reads. An accent that suits neither is darkened just enough. |
| `base` | The app's background. |

These templates draw no logo, counter or footer. The notice is a line under the
subtitle.

Framed template defaults:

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

### Targets, canvas, fonts and locales

- `targets`: store presets (`play-phone`, `play-tablet`, `ios-6.9`,
  `ios-6.5`, `ipad-13`) or custom `{id, width, height, store?}` portrait
  canvases. Each renders into `<out>/<target>/`. See
  [store-targets.md](store-targets.md).
- `canvas`: the v1 single size, default 1080/1920. Portrait only, 320–8192 px
  per side, height greater than width. Use `canvas` or `targets`, not both.
  With neither, the default 1080×1920 canvas renders into the flat v1 layout.
- `fonts.files`: local TTF/OTF/TTC files covering regular and bold weights for
  every required script. Use **static** files: a variable font renders only at
  its default weight, so its headlines would not be bold. A family with no bold
  file is reported in `warnings`. Before rendering, Screenloom reads each font's
  character map. It stops (`E_GLYPH`) when a character exists in no supplied
  font, or when a locale's `fontFamily` matches no supplied font. It warns in
  the manifest when a glyph falls back to another supplied font. `fonts.loadSystemFonts` defaults false; set it true
  explicitly only after confirming the named fonts are installed. Do not
  bundle proprietary fonts without permission. `fonts.family` is the default
  text family when a locale does not set `fontFamily`.
- Mixed scripts: each text line is set in a single font. When a locale's
  `fontFamily` is needed for characters `fonts.family` lacks (Arabic, for
  example), any line that `fonts.family` fully covers, such as a Latin brand
  name or the `01 / 02` counter, uses `fonts.family`. Lines with the locale's
  script keep `fontFamily`. A locale whose copy `fonts.family` already covers
  keeps its own `fontFamily` on every line. Keep Latin words inside a
  non-Latin line to a minimum: they are drawn with the locale font.
- `locales`: map of locale identifier (safe folder name, e.g. `en`, `ar`,
  `fr-FR`) to `direction` (`ltr`/`rtl`), `fontFamily` and a localized
  `footer` (required only when a card uses a framed template). 1–40 locales per run.
- `locales[locale].appLanguageNotice`: required whenever any capture in that
  locale uses another app language. It is drawn on the card: under the
  subtitle, or above the footer on framed templates. For example, French marketing around an English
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

### Feature graphic (Google Play)

`featureGraphic` renders one 1024 × 500 RGB banner per locale
(`feature-graphic-<locale>.png`): the brand lockup, a localized one- or
two-line `tagline` (first line ink, second accent), and optionally a real
capture that bleeds off the bottom edge on the trailing side (on the left for
RTL).

```json
"featureGraphic": {
  "capture": "captures/home.png",
  "uiLocale": "en",
  "crop": { "left": 0, "top": 0, "width": 1170, "height": 1800 },
  "design": { "tone": "deep" },
  "locales": {
    "en": { "tagline": ["Plan less.", "Ship more."] },
    "fr": { "tagline": ["Planifiez moins.", "Livrez plus."] }
  }
}
```

- A locale entry may set its own `capture`, `uiLocale` and `crop`.
- With a capture whose `uiLocale` differs from the marketing locale, the
  locale's `appLanguageNotice` is drawn along the bottom edge.
- `design.tone` (`tint`, `deep` or `base`) makes a flat banner from the app's
  colors, as on the cards.
- `design.background`, without `tone`: `glow` (default), `rings`, `grid` or `plain`.
  `align: "center"` applies only without a capture.
- `colors` may supply another complete app palette.
- Play shows this banner small and may crop it. Keep the tagline short and
  avoid putting critical content at the edges.

### Placeholder copy

Copy, footers, `appLanguageNotice`, `sourceVersion` and `captureNotes` containing `TODO`, `TBD`,
`FIXME` or "lorem ipsum" are rejected, so scaffolded placeholders never ship.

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
- **Contrast**: each text line is measured against the least favorable part of
  the drawn background behind it, including glow, rings and grid. It must reach
  3:1 for large text (≥24 px, or bold ≥18.66 px, in 1080×1920 design px, so
  every target follows the same rule) and 4.5:1 for regular text. The device
  shadow is not included. Failures name the line, colors and ratio, and
  suggest re-running `screenloom palette`. The manifest records every
  measured pair.
- **Language disclosure**: mismatched `uiLocale` without `appLanguageNotice`
  fails, and the notice is drawn on the card.

Font coverage and semantic RTL correctness still require visual inspection.
The manifest rows for `contrast` are `{label, fg, bg, ratio, required, size}`;
`palette` records the four roles used for that card.

## Outputs and checks

The manifest is `schemaVersion: 2` and records the `generator` version. With
`targets`, the per-locale records sit under `targets.<id>.languages`
(with `store`, `label` and `dimensions`). Without targets they sit under the
v1 `languages` key. `featureGraphic` and glyph `warnings` appear when
present.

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
