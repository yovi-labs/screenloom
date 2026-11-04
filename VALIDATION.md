# Validation

The renderer was tested on Windows x64 with Node.js v24.22.1. Its code is
unchanged from the previously tested screenshot skill.

- Generated six RGB PNGs at 1080 × 1920, with ordered write/save slides for
  English, French and Arabic, three contact sheets and a provenance manifest.
- Checked file format, dimensions, absence of alpha, ordering, source/output
  hashes, crop proportions, UI locale and marketing text direction.
- Inspected all locale contact sheets and full-size examples, including
  connected Arabic letters, RTL alignment, French accents and language notices.
- Exercised missing translations, invalid crops, text overflow, undisclosed UI
  language mismatch, duplicate slide IDs, unsafe locale paths, landscape canvases,
  existing outputs and source-asset overwrites. Each was rejected as expected.
- Checked skill YAML, naming, UI metadata and linked resources with Node.
- Tested the self-contained skill from a separate installation directory using
  its own `npm ci` dependencies, without the source app or original plugin package.

The bundled Skill Creator Python validator requires PyYAML, which was not
available. Node YAML checks were used instead. macOS/Linux execution and client
skill discovery were not tested. No claim of universal App Store compatibility,
perfect translation or complete automatic layout validation is made.

Real sample captures show the included functional notebook. Save and persistence
were exercised through its browser UI. French and Arabic marketing accurately
disclose that the sample UI supports English only.
