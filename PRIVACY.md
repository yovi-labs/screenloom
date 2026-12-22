# Privacy behavior

Screenloom by Yovi Labs processes the local configs, screenshots, logos and
fonts selected by the user. Its palette scan reads local app source files and
optional capture images. It writes PNGs, contact sheets and a manifest with
relative source paths, hashes, crops, UI languages, design settings, palette
roles and sources, measured contrast ratios and supplied copy/notes, plus
temporary staging files and a lock file inside the chosen output directory.
`init` writes the config file you name. `export` copies already-rendered files
into the fastlane folder you name and never deletes anything. Review captures
and notes for personal information before sharing exports.

The Screenloom engine (all CLI commands) makes no network requests, collects
no telemetry and sends no files to Yovi Labs. Files remain on the user's
computer until the user deletes them. Users control the inputs, output
location and deletion. Screenloom runs no retention cleanup. npm downloads
dependencies during installation under the distributors' own policies.
Processing by an AI agent (for example Claude Code or Codex) remains subject
to that host's settings, terms and policies. Separately authorized store
uploads send files to the destination store.

The optional sample reading journal saves the books, pages and lines you enter
in browser localStorage under `screenloom-demo-journal`; if storage is
unavailable they last only until the page closes. Clear that key or site data
to erase them. The demo has no backend and transmits nothing.

Questions: [GitHub Issues](https://github.com/yovi-labs/screenloom/issues).
Issues are public: do not attach personal data, private screenshots or secrets.
