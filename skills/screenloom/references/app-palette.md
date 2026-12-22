# Learn the app's palette

Store artwork frames the app; it should feel like the app, not like
Screenloom. Before writing a render config, find the colors the app really
uses for its background, text and actions. Never start from the navy/mint in
Screenloom's own identity, the sample reading journal configs or a previous project.

## 1. Collect the sources

Look at the app repository, its design tokens and the actual rendered screens:

- **Web**: CSS custom properties, Tailwind theme/config, design-token JSON,
  component styles and the computed styles in a running browser.
- **React Native / Expo**: theme objects, `useColorScheme` palettes, styled
  components and navigation theme.
- **Flutter**: `ThemeData`, `ColorScheme`, `Color(0xFF...)` declarations.
- **Android**: `res/values/colors.xml`, `themes.xml`, Material theme roles.
- **iOS / macOS**: `Assets.xcassets` color sets, SwiftUI `Color` / `UIColor`
  definitions, storyboard colors.
- **Identity**: app icon, splash screen, website, existing store listing art
  and any brand guide supplied by the project.

If the app has light and dark palettes, note both. The capture you market
should be matched by one of them; do not invent a third palette.

## 2. Run the palette scan

```sh
node scripts/screenloom.cjs palette /path/to/app --captures /path/to/captures --tools .store-tools
```

- `--captures` takes a file or directory of real app captures; repeat it for
  several sources. Up to 24 PNG/JPEG/WebP captures are sampled at thumbnail
  size to find their dominant colors.
- `--tools` points to a directory containing `node_modules` with `sharp`
  (optional when `sharp` resolves from the skill/project already).
- `--json` prints the full report; `--out report.json` also saves it.

The scan reads local source files only (CSS, Tailwind/JSON tokens, JS/TS,
Dart, Swift, Kotlin/Java, XML, plists, SVG; it skips dependency/build folders
and large files). It reads hex, `rgb()`, `hsl()`, `oklch()`, Dart/Kotlin
`Color(0xFF…)` and Swift `Color(red:green:blue:)`/`Color(hex:)` values, with the
name each is assigned to. It does not read Xcode `.colorset` files or follow
aliases such as `primary = Purple40`; check those by hand. It does not modify
the app or make network requests.

## 3. Read and verify the report

The report lists scanned-file and capture counts, candidate colors with source
locations, and a suggested four-role palette with its reasoning and contrast
ratios against the chosen background:

| Role | Meaning | Target | How the scan chooses it |
| --- | --- | --- | --- |
| `background` | Screen/paper surface behind everything | — | Dominant capture color when it covers at least 20% of sampled pixels; otherwise a declared background/surface token; else the most common capture color. |
| `ink` | Headlines, brand line, primary text | 4.5:1 | Declared text token that already meets 4.5:1; otherwise the most frequent source color meeting it; otherwise a derived light/dark neutral, adjusted to reach 4.5:1. |
| `muted` | Subtitles, footer, sequence, secondary copy | 4.5:1 | Declared secondary/muted token meeting 4.5:1; otherwise a mix of `ink` into `background` until it reaches 4.5:1. |
| `accent` | Card color for `tint` and `deep`; kicker, second headline line and notice on framed templates | — (3:1 as text on framed templates) | Declared brand/primary/action color with at least 0.18 saturation, preferring one the captures really show; without a declared one, a vivid source color or the most common vivid color in the captures. It is kept exactly as the app has it. If it is below 3:1 on the background, a note gives the variant to use on framed templates (`accentText`). |

The suggested `design` is always `hero` with `tone: "tint"`: the card color is
then made from the app's background and accent, so it follows the app whether it
is light or dark. Vary the layouts for the story.

Compare the suggestions with what you can actually see: the icon, the icon's
contrast against its surrounding surface, real screenshots, existing store
art and brand instructions. Captures are ground truth for the app's live
surface; a config or test fixture may use colors the shipped app does not.
If a color declaration comes from a sample/test file, ignore it and use the
real token instead. When a color is generated in code or an image rather than
written as a literal, pick it from the capture or from an existing computed
style.

## 4. Record where the colors came from

Put concrete provenance in `brand.paletteSource`, for example:

```json
"paletteSource": [
  "app/src/theme/tokens.css (--color-canvas, --color-ink, --color-accent)",
  "captures/home.png and captures/library.png (real app, 390 x 844)",
  "brand/icon.svg"
]
```

A short list of files/captures with the colors taken from each is enough.
Reviewers should be able to see immediately that the palette belongs to this
app and not to Screenloom or an earlier project.

## 5. Apply it to every treatment

`brand.colors` is required and must contain all four roles as six-digit hex
values. Everything else is derived from those roles unless you override it:
the card color of `hero`, `page` and `closeup` (`tone`), device frame/bezel and borders, shadow, divider, background glow/rings/grid
tint and the notice pill surface. Per-slide `colors` may swap in another
complete palette from the same app (for example its light theme on a light
card), but never an unrelated palette.

- **Card colors**: `tint` for most cards, `deep` for one or two. Both follow the
  app. If its accent is too loud as a full card, stay with `tint` or `base`
  instead of choosing another color.
- **Dark treatment** (framed templates): use the app's dark background/ink and its accent. The
  "premium dark" look comes from spacing, type scale, restrained glow/rings
  and a tinted device frame, not from Screenloom's navy/mint.
- **Minimal light treatment** (framed templates): use the app's paper/surface and text colors
  (or its light-theme tokens). A frameless or outlined capture on a plain
  background usually looks best.
- If the app is light-only, the dark cards can use the app's dark neutral
  (often its icon/ink color) as the background with its light surface color
  as ink, and the app's accent. If the app has no dark surface at all, prefer
  light cards and a different rhythm technique (type scale, framing, spacing)
  instead of inventing a dark theme.

## 6. Resolve contrast failures honestly

The renderer measures every line's contrast against the background drawn behind it
and refuses to export when large/bold text is below 3:1 or regular text is
below 4.5:1 (`notice` is checked against the pill surface). When that happens:

- Prefer a stronger color that already exists in the app (for example a
  darker/lighter text token).
- On framed templates, use the scan's `accentText` when the exact accent is too
  pale for text, and mention both in `paletteSource`.
- Do not lower the threshold by shrinking text or ignoring the error, and do
  not silently replace the app's color with an unrelated one.

Re-run the scan/renderer and inspect the rendered screenshot after any change.
