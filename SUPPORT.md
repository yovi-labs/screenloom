# Support

Report bugs and request improvements through
[GitHub Issues](https://github.com/yovi-labs/screenloom/issues).
No response-time commitment is made.

Include your Node.js version, operating system, exact error and a minimal
non-private config. Do not include credentials, customer screenshots or keys.

- Missing sharp/resvg: run `npm ci` inside the skill folder, or pass `--tools`
  pointing to the directory where those packages are installed.
- Missing files: resolve asset paths relative to the JSON config.
- Missing translation: provide every requested locale on every slide.
- Crop error: use integer coordinates within the oriented capture bounds.
- Text too long: shorten the line; keep readable font sizes.
- Nonempty output: choose a fresh folder; use `--overwrite` for owned exports.
- Arabic: supply a shaping-capable font and visually inspect the result.
