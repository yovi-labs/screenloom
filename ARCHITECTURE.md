# Architecture

Screenloom is an agent skill (`skills/screenloom/SKILL.md`) backed by a small,
dependency-light Node.js engine. The skill text tells an agent *how* to make
truthful store artwork; the engine makes the deterministic parts repeatable and
refuses the unsafe ones.

```
skills/screenloom/
├── SKILL.md                 workflow for the agent (progressive disclosure)
├── references/              loaded on demand: config, CLI, store targets, palette, upload
├── schema/                  JSON Schema for configs (editor autocomplete + CI checks)
├── scripts/
│   ├── screenloom.cjs       CLI: doctor | palette | init | validate | render | export | targets
│   ├── render.cjs           v1-compatible entry point (= screenloom render)
│   └── palette.cjs          v1-compatible entry point (= screenloom palette)
├── lib/                     the engine (CommonJS, no build step)
│   ├── index.cjs            public API
│   ├── config.cjs           load + validate config → Plan (pure, no output writes)
│   ├── presets.cjs          store targets and feature-graphic size
│   ├── design.cjs           template/tone/theme vocabulary, card colors from the app palette
│   ├── text.cjs             TextSetter: glyph-metric fitting, bounds, WCAG contrast
│   ├── layers.cjs           backgrounds and device treatments (SVG)
│   ├── poster.cjs           hero, page and closeup cards → SVG
│   ├── compose.cjs          framed cards → SVG; LAYOUTS = one strategy per template
│   ├── feature-graphic.cjs  1024×500 Play banner composer
│   ├── fonts.cjs            OpenType cmap/name reader → glyph coverage check
│   ├── output.cjs           OutputTransaction: lock, stage, guard, commit
│   ├── render.cjs           orchestrator: plan → glyphs → compose → rasterize → commit
│   ├── palette.cjs          palette scan of app source + captures
│   ├── scaffold.cjs         `init`: starter config with TODO copy
│   ├── export.cjs           fastlane supply/deliver folder layout
│   ├── doctor.cjs           runtime check
│   ├── color.cjs, deps.cjs, util.cjs
├── test/check.cjs           end-to-end suite (temp dirs only)
└── examples/                real captures of the bundled sample app + configs
```

## Render pipeline

```
config.json ──loadPlan──▶ Plan ──checkGlyphs──▶ (E_GLYPH?)
                           │
          for target × locale × slide
                           ▼
      captureCache (decode/EXIF once, crop once)
                           ▼
      composePoster (hero, page, closeup) or composeSlide (LAYOUTS[template])
                           │   (fit, min size, bounds, contrast → report)
                           ▼
                     SVG string ──resvg──▶ PNG ──sharp flatten/RGB──▶ bytes
                           ▼
      sink.write(rel, bytes)   (OutputTransaction, or NullSink for validate)
                           ▼
      sink.commit(manifest)    stale check → link guard → move → prune → manifest last
```

Design rules that keep this predictable:

- **Validation is shared.** `validate` runs the exact render pipeline with a
  `NullSink`, minus rasterization, so a config that validates will render.
- **Composition is pure.** `poster.cjs`, `compose.cjs` and `feature-graphic.cjs` take buffers
  and return SVG plus a report; they never touch the filesystem.
- **All geometry is authored at 1080×1920** and scaled by `sx`, `sy` and
  `ts = min(sx, sy)`. The `play-phone` target is pixel-identical to the v1
  canvas; the test suite asserts this.
- **Output is transactional.** Files are staged in `.screenloom-tmp-*`, the
  directory is locked with `.screenloom.lock`, inputs are inode-snapshotted so a
  hard/symlinked output can never overwrite a source, and `manifest.json` moves
  last so it only ever describes a complete set.
- **Errors carry codes** (`ScreenloomError.code`): `E_CONFIG`, `E_LAYOUT`,
  `E_CONTRAST`, `E_GLYPH`, `E_OUTPUT`, `E_DEPS`, `E_EXPORT`, `E_USAGE`. The CLI
  prints `error[CODE]: message` and exits 1 (2 for usage).
- **Honesty is enforced, not suggested.** Mismatched UI language without a
  visible notice, `TODO` placeholder copy, missing glyphs and low contrast all
  stop the render.

## Manifest

`manifest.json` (`schemaVersion: 2`) records, per card: file, slide, resolved
design, direction, UI locale, copy, source path + SHA-256, crop, screen box,
palette, every measured contrast pair, fitted text sizes and the export SHA-256.
Without `targets` it keeps the v1 shape (`dimensions`, `languages`); with
`targets` it nests them under `targets.<id>`. `featureGraphic` and glyph
`warnings` are added when present. `export` trusts nothing it cannot re-hash.

## Extending

- **New framed template:** add a strategy to `LAYOUTS` in `compose.cjs`, its defaults
  to `TEMPLATE_DEFAULTS` and its name to `OPTIONS.template` in `design.cjs`, the
  enum in the schema, and a case in `examples/variants-en.json`. Flat-color
  templates go in `poster.cjs` and the `POSTERS` list instead.
- **New store target:** add it to `TARGETS` in `presets.cjs` (with its
  `fastlane` mapping) and to the schema enum; cite the store page you checked.
- **New export layout:** add a function beside `exportFastlane`; verify hashes
  before writing, refuse overwrites by default, never delete.

Keep the engine free of network access and telemetry: it reads local files and
writes only inside `--out` (or `--dest` for export).
