---
name: screenloom
description: Create polished, localized Google Play or App Store screenshot sets from real app captures, using the app's own palette and typography, with brand styling, layouts and device treatments, benefit-led copy, reproducible exports and optional authorized listing submission. Use for store marketing screenshots and listing artwork, rather than redesigning the app itself.
---

# Screenloom — App Store Screenshots

Turn the app's useful actions into a convincing visual story. Keep the interface
authentic and make the surrounding artwork feel like the project's own brand.

This skill ships with **Screenloom by Yovi Labs**. For first-time setup, read
[the skill README](README.md), run `npm ci` from this skill directory and use
its pinned dependencies. Examples live in `examples/`. Do not install
unpinned alternatives when the packaged lockfile is available.

## Establish the target

Inspect the current project's instructions, app, brand assets and existing store
artwork. Determine the destination store, requested locales, supported **app**
languages, intended version and whether the request includes publication.
Infer these from connected sources and the repository before asking questions.
Do not carry a previous project's colors, package name, links or credentials
into this one. Respect its local installation and emulator constraints.

Choose a short feature story, usually four to six cards. Start with the core
value, then show a useful workflow, the result and a reason to return. For a
learning app this might be path → lesson → references → quiz → progress.
For another product, select its own real value. Profile, language selection and
theme settings seldom deserve the lead unless they are core to that product.

## Capture credible app states

- Use the actual app and an appropriate, functioning environment. Verify the
  catalogue/data is populated before taking marketing captures. An empty,
  loading, error or unavailable state is a reason to investigate or choose a
  different working feature, not to invent content over its pixels.
- Use available supported computer/browser controls for UI actions. Prefer an
  existing emulator/device. Capture at its native resolution; a platform capture
  command may save pixels but should not bypass the approved UI interaction API.
- Walk through the real interaction to show selection, completion or progress.
  Use an authorized demo/test context where possible. Preserve existing user
  data, and record which state was changed. Do not manufacture metrics,
  testimonials, reviews, approvals or functionality.
- Keep original captures separate from exports. Crop unrelated chrome when
  useful, preserve the screenshot's aspect ratio, and leave app labels and
  numbers intact. A cropped panel should be described as an interface detail
  rather than an exact full-device screenshot.

## Learn the app's palette

Before designing any card, extract the app's real palette from its source and
actual captures. Do not reuse Screenloom's navy/mint demo colors or a previous
project's colors. Run [scripts/palette.cjs](scripts/palette.cjs) against the
app repository and the real captures, compare its suggestions with the app's
icon, brand assets and visible screens, and record where each color came from
in `brand.paletteSource`. Read [references/app-palette.md](references/app-palette.md)
for the scan, role mapping, contrast rules and how to handle light/dark apps.

## Design and localize

Use the app's real logo, palette and typography. Start from the extracted
palette: every treatment, including dark and light cards, gets its colors from
`brand.colors` (and per-slide app palettes), never from Screenloom's own
identity. See [assets/config.example.json](assets/config.example.json) and the
variants in `examples/` for starting points.

A reliable treatment is a small brand lockup, a large two-line benefit
headline, one or two short support lines and a generously sized real screen.
Mix the available structures for rhythm: `classic` (copy above a framed
capture), `spotlight` (tighter copy over an accent glow), `split` (large
capture above the copy) and `minimal` (frameless capture on a plain light
surface). Backgrounds can be `rings`, `grid`, `glow` or `plain`; devices
`frame`, `bare` or `outline`; text `start`- or `center`-aligned. "Premium
dark" and "minimal light" are treatments, not fixed colors: apply them with
the app's own palette and keep the app recognizable. Make the first cards
understandable at store thumbnail size. A competitor can inform hierarchy; do
not copy its identity.

Write specific benefits supported by the visible feature. Use idiomatic copy
for every requested locale, including accents and punctuation. Check all
requested languages explicitly; do not silently omit one or imply an
unsupported app language. If French marketing uses an English app capture,
disclose the available app languages clearly in the image (the renderer's
notice pill or line) and listing text. Do not paint a fictional French
interface over an English screenshot.

For Arabic and other RTL locales, use a font with actual glyph coverage and
shaping, align the marketing text appropriately, and inspect rendered reading
order. Do not reverse strings manually or assume translated captions make an
LTR app capture RTL. Keep cross-locale claims and feature order consistent.

For a repeatable layout, use [scripts/render.cjs](scripts/render.cjs). Read
[references/render-config.md](references/render-config.md) for setup and the
schema, then adapt [assets/config.example.json](assets/config.example.json) to
the project. This helper creates a new vector composition and typesets copy
around unaltered captures; it does not redesign the UI. It derives frame,
glow and pill surfaces from the app palette and refuses text below its measured
contrast threshold. Use the available image generation workflow when the task
needs generated raster art or image editing, then preserve authentic app
captures in the final composition.

The renderer exports numbered RGB PNGs, per-locale contact sheets and a manifest
with capture hashes, crop rectangles, UI languages, palette provenance,
measured contrast ratios and export hashes. It stages writes atomically, locks
the output directory against concurrent runs and never deletes unrelated files.
Choose a fresh output directory; use `--overwrite` only to regenerate owned
exports, and add `--prune` to remove earlier exports that the new set no longer
includes. It takes local assets and does not upload anything.

## Verify and hand off

Before publishing, check the destination store's current official image limits
and device-size requirements. A 1080 × 1920 export is a useful Android portrait
default, not a universal iPhone/App Store submission size.

Inspect every locale's contact sheet and representative full-size images.
Check text clipping, Arabic shaping, legibility, truthful feature claims,
consistent order, correct locale-to-capture mapping, complete UI panels and
that the palette still matches the app. Check the manifest's `paletteSource`
and `contrast` entries. Check dimensions, format, color mode, transparency and
file sizes against the chosen store's requirements. Script checks do not
replace visual inspection.

Deliver the images, previews, manifest and project-specific generation config
or script. Include a portable archive when useful. Keep app data, credentials,
customer captures and signing keys out of this reusable skill and its archive.
Commit/push project artwork only within the conversation's authorized scope.
Do not rebuild a binary merely to update listing artwork.

## Optional store submission

Publish only when the conversation authorizes that destination and change.
Existing authorization persists; do not invent an extra approval step. Creating
artwork alone does not authorize changing the app package, production track,
privacy declarations, billing or release rollout settings.

For Google Play, read [references/store-upload.md](references/store-upload.md).
Use an appropriate connector when sufficient, otherwise the supported browser
API. Verify each locale's actual saved image order and final submission state.
Save browser proof of external changes and show it in the final response.
Distinguish saved draft, submitted, approved and publicly live. Stop after the
authorized submission is visibly confirmed; an external review is not a reason
to resubmit repeatedly or promise background monitoring that is not scheduled.
