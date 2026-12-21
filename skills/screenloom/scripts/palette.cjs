#!/usr/bin/env node
// Compatibility entry point (v1): `node scripts/palette.cjs <project> --captures <dir>`
// is the same as `node scripts/screenloom.cjs palette <project> --captures <dir>`.
const { suggest, contrast, luminance, saturation } = require("../lib/palette.cjs");
module.exports = { suggest, contrast, luminance, saturation };
if (require.main === module) {
  const args = process.argv.slice(2);
  require("./screenloom.cjs")
    .main(!args.length || args[0] === "--help" || args[0] === "-h" ? ["--help"] : ["palette", ...args])
    .catch((error) => {
      console.error(`error[${error.code ?? "E_INTERNAL"}]: ${error.message}`);
      process.exitCode = error.exitCode ?? 1;
    });
}
