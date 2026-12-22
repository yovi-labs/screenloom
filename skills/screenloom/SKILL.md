---
name: screenloom
description: Create polished, localized App Store and Google Play screenshot sets, Play feature graphics and fastlane-ready exports from REAL app captures, in the app's own palette and fonts, with contrast, glyph and layout checks and a provenance manifest. Use whenever the user wants store screenshots, listing artwork, ASO images, iPhone/iPad/Android screenshot sizes, a feature graphic, localized or RTL store images, or to refresh/translate existing store art, even if they only say "make my app look good on the store". Not for redesigning the app UI itself.
license: MIT
compatibility: Requires Node.js 22+ and local file access; installs two pinned npm packages (sharp, @resvg/resvg-js) inside this skill folder.
---

# Screenloom: store artwork from real screens

Turn the app's useful actions into a convincing visual story. Keep every
interface pixel authentic and make the surrounding artwork feel like the app's
own brand. The engine in this folder does the repeatable parts (palette scan,
layout, typesetting, contrast, glyph coverage, exports) and refuses the unsafe
ones; your job is the judgment: which states to capture, what is true to
claim, and whether the result looks right.

## Setup (once per install)

All commands run from **this skill's folder** (in Claude Code:
`${CLAUDE_SKILL_DIR}`). Use the pinned lockfile; do not install alternatives.

```sh
npm ci --no-audit --no-fund
node scripts/screenloom.cjs doctor        # node, sharp, resvg, fonts
```

`node scripts/screenloom.cjs --help` lists every command. Exact flags and
outputs are in [references/cli.md](references/cli.md). Every command prints
JSON or plain text, exits non-zero on failure, and starts its error message
with a code such as `error[E_CONTRAST]`. Use the code to decide the fix.

## Workflow

### 1. Establish the target

Read the project's instructions, app, brand assets and existing store art.
Work out the destination stores and devices, the requested marketing locales,
the app's **actual** UI languages, the version being shown, and whether
publishing is in scope. Infer from the repo and connected sources before
asking. Never carry a previous project's colors, names, links or credentials
into this one.

Pick store targets from [references/store-targets.md](references/store-targets.md)
(`play-phone`, `play-tablet`, `ios-6.9`, `ios-6.5`, `ipad-13`, or a custom
size). One config renders all of them. Sizes change, so confirm the store's
live specification before submitting.

Choose a short story, usually four to six cards: the core value, a useful
workflow, the result, and a reason to return. Settings, profile and language
pickers rarely deserve a card unless they are the product.

### 2. Capture credible app states

- Use the real app in a working environment, with populated data. An empty,
  loading or error state is a reason to investigate or pick another feature,
  never a reason to paint content over its pixels.
- Drive the UI through supported browser, emulator or device controls and
  capture at native resolution. Use a demo or test account where possible,
  preserve the user's data, and note what you changed.
- Never manufacture metrics, reviews, testimonials, awards or features.
- Keep the original captures outside the output folder. Crops are recorded
  in the manifest; the capture's aspect ratio is always preserved.

### 3. Learn the app's palette

```sh
node scripts/screenloom.cjs palette /path/to/app --captures /path/to/captures
```

Compare the suggestion with the icon, the brand assets and the screens you
can see. Captures are ground truth; ignore colors that only appear in test
fixtures. Record where each color came from in `brand.paletteSource`. See
[references/app-palette.md](references/app-palette.md) for role mapping,
light/dark apps and honest contrast fixes.

### 4. Scaffold and write the config

```sh
node scripts/screenloom.cjs init /path/to/app --captures /path/to/captures \
  --config /path/to/app/store-art/screenloom.json --locales en,fr,ar --targets play-phone,ios-6.9
```

`init` writes one slide per capture (sorted by filename), the scanned palette,
bundled Noto fonts and placeholder copy marked `TODO`. The renderer refuses
`TODO` text, so you cannot ship placeholders by accident. Keep configs,
captures and exports in the **project**, never inside this skill folder.

Then edit the config (schema: [schema/screenloom.schema.json](schema/screenloom.schema.json),
keys: [references/render-config.md](references/render-config.md)):

- **Copy:** a two-line benefit headline, one or two short support lines and
  an optional kicker per card (usually better without). Be specific and truthful about what the
  capture actually shows. Write idiomatic copy in every requested locale,
  with correct accents and punctuation. Do not omit a locale silently.
- **Language honesty:** set `uiLocale` to the language visible in each
  capture (`init` leaves it as `TODO`). If French marketing frames an English UI, `appLanguageNotice` is
  required and is drawn on the card ("Application en anglais uniquement").
  Never paint a fictional translated UI over a real capture.
- **RTL:** set `direction: "rtl"` and a font that really covers the script.
  Never reverse strings by hand.
- **Design:** lead with `hero`, then vary with `page` (needs a tall crop whose
  bottom edge falls between rows) and `closeup` (crop to the one panel that
  proves the headline). Use `tone: "tint"` for most cards and `"deep"` for one or
  two. Card colors are made from `brand.colors`, so get the app's real background
  and accent right and never pick a palette yourself. If the app's accent is too
  loud as a full card, use `tint` or `base`. `classic`, `spotlight`, `split` and
  `minimal` are older framed layouts; use them only when asked. Make the first
  two cards readable at thumbnail size.
- **Captures:** choose screens with real, varied content. An empty or plain screen
  makes a weak card whatever the layout. Capture at 3x where possible.
- **Fonts:** prefer the app's own licensed fonts, as static Regular and Bold
  files (variable fonts render at one weight only). Never bundle proprietary
  fonts without permission.
- **Feature graphic** (Google Play): add `featureGraphic` with a localized
  `tagline` and optionally a real capture. It renders 1024×500 per locale.

### 5. Validate, then render

```sh
node scripts/screenloom.cjs validate store-art/screenloom.json
node scripts/screenloom.cjs render store-art/screenloom.json --out store-art/v1
```

`validate` runs the full layout pipeline and writes nothing. It catches copy
that does not fit or falls below minimum size, collisions with the capture,
contrast below 4.5:1 (3:1 for large text), missing glyphs, crops out of
bounds, undisclosed UI language and placeholder copy. Fix the cause rather
than working around it: shorten copy, choose another template, or pick a
stronger color **that exists in the app**. Never shrink text or swap in
unrelated colors to get past contrast.

`render` writes numbered RGB PNGs per target and locale, contact sheets,
feature graphics and `manifest.json`, with source and export SHA-256 hashes,
crops, palettes and every measured contrast ratio. Writes are atomic and
locked, and the renderer never overwrites a source file. Use a fresh `--out`;
`--overwrite` regenerates its own exports and `--prune` removes ones that are
no longer in the set.

### 6. Inspect like a reviewer

Scripts do not replace looking. Open every `preview-<locale>.png` contact
sheet and at least one full-size card per locale, per target and per distinct
template. Check:

- shaping and reading order for RTL locales
- accents and punctuation
- clipping and legibility
- that the crop shows the complete UI panel
- that each locale's card uses the right capture
- that claims are true, and the same claims in the same order across locales
- that the palette still reads as this app

Read the `warnings` in the manifest: a glyph falling back to another font is
allowed but deserves a look, and a missing bold font makes headlines thin.

### 7. Export and hand off

```sh
node scripts/screenloom.cjs export store-art/v1 --to fastlane --dest fastlane \
  --locale en=en-US --locale fr=fr-FR
```

This copies verified files into the folders fastlane `supply` (Play) and
`deliver` (App Store) read from. It re-hashes every file against the manifest
and refuses to overwrite unless you pass `--overwrite`. Read its `warnings`:
leftover images in the destination would be uploaded too. Check store locale
codes against fastlane's supported list.

Deliver the images, contact sheets, manifest and the project's config. Keep
credentials, customer data and signing keys out of the artwork and out of this
skill. Commit or push only within the authorized scope. New artwork never
requires rebuilding the app binary.

## Optional store submission

Publish only when the conversation authorizes that exact destination and
change. Making artwork does not authorize changing the app package, release
tracks, pricing, privacy declarations or rollout. For Google Play, read
[references/store-upload.md](references/store-upload.md). Verify each locale's
saved image order against the manifest, keep a screenshot as proof of the
external change, and distinguish clearly between saved draft, submitted, in
review and live. Do not resubmit to hurry a review.

## When something fails

| Code | Meaning | Usual fix |
| --- | --- | --- |
| `E_LAYOUT` | Copy does not fit, is too small, or collides with the capture | Shorten the copy, use fewer lines, or switch template (`closeup` or `page` with a different crop) |
| `E_CONTRAST` | A text line is below its WCAG threshold | Use a stronger color from the app's own tokens; re-run `palette` |
| `E_GLYPH` | A character exists in none of the fonts | Add a font that covers the script, or fix a stray character |
| `E_CONFIG` | Invalid or incomplete config, `TODO` copy, undisclosed UI language | Follow the message; check the schema |
| `E_OUTPUT` | Output not empty, stale files, locked, or linked to a source | Use a fresh `--out`, or `--overwrite --prune`; delete a lock only if a run crashed |
| `E_DEPS` | sharp or resvg missing | `npm ci` in this folder, or `--tools <dir>` |
| `E_EXPORT` | A file is missing or changed since render, or the destination exists | Re-render, or pass `--overwrite` deliberately |
