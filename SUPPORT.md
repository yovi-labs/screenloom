# Support

Report bugs and request improvements through
[GitHub Issues](https://github.com/yovi-labs/screenloom/issues).
No response-time commitment is made.

Include the output of `node scripts/screenloom.cjs doctor`, your operating
system, the exact `error[CODE]` message and a minimal non-private config. Do not include credentials, customer screenshots or keys.

- Missing sharp/resvg: run `npm ci` inside the skill folder, or pass `--tools`
  pointing to the directory where those packages are installed.
- Palette scan: pass the app source directory and repeat `--captures` for each
  capture folder. Verify suggestions against the real app.
- Low contrast: choose a darker/lighter app token or the scan's `accentText`;
  text below 4.5:1 regular / 3:1 large is rejected.
- Missing files: resolve asset paths relative to the JSON config.
- Missing translation: provide every requested locale on every slide.
- Crop error: use integer coordinates within the oriented capture bounds.
- Text too long: shorten the line; keep readable font sizes.
- Unknown design key: allowed keys are template, tone, theme, background, device,
  align and notice with the documented values.
- Nonempty output: choose a fresh folder; use `--overwrite` for owned exports.
- Stale exports: add `--prune` with `--overwrite`; unrelated files are kept.
- Locked output: wait for the other render or remove `.screenloom.lock` only if
  a crashed run left it behind.
- Arabic: supply a shaping-capable font and visually inspect the result.
- `E_GLYPH`: a character exists in no supplied font, or `fontFamily` does not
  match a family inside `fonts.files`. Add a covering font or fix the copy.
- Placeholder copy: replace every `TODO` that `init` wrote with real copy.
- `E_EXPORT`: an export changed or went missing after rendering. Re-render, or
  pass `--overwrite` to replace existing fastlane files deliberately.
