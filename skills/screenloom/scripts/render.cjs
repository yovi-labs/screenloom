#!/usr/bin/env node
// Compatibility entry point (v1): `node scripts/render.cjs <config> --out <dir> ...`
// is the same as `node scripts/screenloom.cjs render <config> --out <dir> ...`.
const { renderConfig } = require("../lib/render.cjs");
module.exports = { renderConfig };
if (require.main === module) {
  const args = process.argv.slice(2);
  require("./screenloom.cjs")
    .main(args[0] === "--help" || args[0] === "-h" ? args : ["render", ...args])
    .catch((error) => {
      console.error(`error[${error.code ?? "E_INTERNAL"}]: ${error.message}`);
      process.exitCode = error.exitCode ?? 1;
    });
}
