// Transactional output directory: lock, stage, guard, commit.
//
//   open()   create/lock <out>, clear abandoned staging, refuse nonempty
//            output without --overwrite, make a hidden staging folder
//   write()  put a file into staging (nothing visible changes yet)
//   commit() detect stale exports, refuse targets linked to source assets,
//            move files into place, prune, move manifest.json last
//   close()  always: remove staging + lock, remove <out> if we created it
//            and it is still empty
//
// A failed or interrupted render therefore leaves the previous complete set
// (and its manifest) untouched, and never deletes unrelated files.
const fs = require("node:fs/promises");
const path = require("node:path");
const { ScreenloomError, assert } = require("./util.cjs");

const LOCK_NAME = ".screenloom.lock";
const STAGING_PREFIX = ".screenloom-tmp-";
const EXPORT_NAME = /^[a-z0-9-]+-\d{2}-[a-z0-9-]+\.png$/i;
const ROOT_NAME = /^(?:manifest\.json|preview-[a-z0-9-]+\.png|feature-graphic-[a-z0-9-]+\.png)$/i;
const PREVIEW_NAME = /^preview-[a-z0-9-]+\.png$/i;

/** Files Screenloom owns in <out>: v1 flat layout and v2 per-target layout. */
async function listManaged(dir) {
  const found = [];
  const entries = async (d) => {
    try {
      return await fs.readdir(d, { withFileTypes: true });
    } catch {
      return [];
    }
  };
  for (const entry of await entries(dir)) {
    if (entry.name === LOCK_NAME || entry.name.startsWith(STAGING_PREFIX)) continue;
    if (!entry.isDirectory()) {
      if (ROOT_NAME.test(entry.name)) found.push(entry.name);
      continue;
    }
    for (const child of await entries(path.join(dir, entry.name))) {
      const rel = `${entry.name}/${child.name}`;
      if (!child.isDirectory()) {
        if (EXPORT_NAME.test(child.name) || PREVIEW_NAME.test(child.name)) found.push(rel);
        continue;
      }
      for (const leaf of await entries(path.join(dir, rel)))
        if (!leaf.isDirectory() && EXPORT_NAME.test(leaf.name)) found.push(`${rel}/${leaf.name}`);
    }
  }
  return found;
}

async function removeEmptyDirs(output, relatives) {
  // Deepest first so <target>/<locale> goes before <target>.
  const dirs = new Set();
  for (const rel of relatives) {
    let dir = path.dirname(path.join(output, rel));
    while (path.resolve(dir) !== output && dir.startsWith(output)) {
      dirs.add(dir);
      dir = path.dirname(dir);
    }
  }
  for (const dir of [...dirs].sort((a, b) => b.length - a.length)) {
    try {
      if (!(await fs.readdir(dir)).length) await fs.rmdir(dir);
    } catch {
      // Keep non-empty or already-removed directories.
    }
  }
}

class OutputTransaction {
  /**
   * @param {string} output absolute output directory
   * @param {{overwrite?: boolean, prune?: boolean, sourcePaths: string[]}} o
   */
  static async open(output, { overwrite = false, prune = false, sourcePaths = [] }) {
    const tx = new OutputTransaction(output, overwrite, prune);
    // Snapshot input identities before anything is written.
    for (const file of sourcePaths) {
      try {
        const stat = await fs.stat(file);
        tx.sourceStats.push({ path: file, dev: stat.dev, ino: stat.ino });
      } catch {
        // Missing sources fail elsewhere.
      }
    }
    try {
      await fs.access(output);
    } catch {
      tx.createdOutput = true;
    }
    try {
      await fs.mkdir(output, { recursive: true });
    } catch (error) {
      throw new ScreenloomError(`Cannot create output directory ${output}: ${error.message}`, "E_OUTPUT");
    }
    await tx.lock();
    try {
      const visible = (await fs.readdir(output)).filter((name) => name !== LOCK_NAME);
      for (const name of visible)
        if (name.startsWith(STAGING_PREFIX)) await fs.rm(path.join(output, name), { recursive: true, force: true });
      const remaining = visible.filter((name) => !name.startsWith(STAGING_PREFIX));
      assert(
        !remaining.length || overwrite,
        "Output is nonempty. Choose a new directory or explicitly pass --overwrite for your own exports.",
        "E_OUTPUT"
      );
      tx.staging = await fs.mkdtemp(path.join(output, STAGING_PREFIX));
    } catch (error) {
      await tx.close();
      throw error;
    }
    return tx;
  }

  constructor(output, overwrite, prune) {
    this.output = output;
    this.overwrite = overwrite;
    this.prune = prune;
    this.lockPath = path.join(output, LOCK_NAME);
    this.sourceStats = [];
    this.planned = new Set();
    this.staging = null;
    this.createdOutput = false;
    this.locked = false;
  }

  async lock() {
    let handle = null;
    try {
      handle = await fs.open(this.lockPath, "wx");
      await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
      await handle.close();
      this.locked = true;
    } catch (error) {
      if (handle) await handle.close().catch(() => {});
      if (error.code !== "EEXIST") await fs.rm(this.lockPath, { force: true }).catch(() => {});
      if (this.createdOutput) await fs.rmdir(this.output).catch(() => {});
      if (error.code === "EEXIST") {
        let holder = "";
        try {
          holder = await fs.readFile(this.lockPath, "utf8");
        } catch {
          // An unreadable lock still blocks the directory.
        }
        throw new ScreenloomError(
          `Output is locked by another render (${this.lockPath}${
            holder ? `: ${holder.replace(/\s+/g, " ").trim()}` : ""
          }). Wait for that run to finish, or delete the lock file if it crashed.`,
          "E_OUTPUT"
        );
      }
      throw new ScreenloomError(`Cannot lock output directory ${this.output}: ${error.message}`, "E_OUTPUT");
    }
  }

  /** Stage one file at a POSIX-style path relative to the output. */
  async write(rel, bytes) {
    const target = path.join(this.staging, rel);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
    this.planned.add(rel);
  }

  /** The input file that `rel` already is (same path, hardlink or symlink), if any. */
  async linkedSource(rel) {
    let stat;
    try {
      stat = await fs.stat(path.join(this.output, rel));
    } catch (error) {
      if (error.code === "ENOENT") return undefined;
      throw error;
    }
    return this.sourceStats.find((source) => stat.dev === source.dev && stat.ino === source.ino);
  }

  /** Publish staged files; `manifest` is written and moved last. Returns pruned count. */
  async commit(manifest) {
    await this.write("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
    const stale = [];
    for (const rel of await listManaged(this.output))
      if (!this.planned.has(rel) && !(await this.linkedSource(rel))) stale.push(rel);
    if (stale.length && !this.prune)
      throw new ScreenloomError(
        `Output contains ${stale.length} stale export(s) not in this render: ${stale.slice(0, 4).join(", ")}${
          stale.length > 4 ? "…" : ""
        }. Re-run with --prune to remove them, or use a fresh directory.`,
        "E_OUTPUT"
      );
    // Refuse to replace any target linked to an input (hardlink, symlink or reparse point).
    for (const rel of this.planned) {
      const source = await this.linkedSource(rel);
      if (source) throw new ScreenloomError(`Output would overwrite a source asset linked to ${rel} (${source.path})`, "E_OUTPUT");
    }
    for (const rel of [...this.planned].sort()) {
      if (rel === "manifest.json") continue;
      const destination = path.join(this.output, rel);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.rename(path.join(this.staging, rel), destination);
    }
    for (const rel of stale) await fs.rm(path.join(this.output, rel), { force: true });
    if (stale.length) await removeEmptyDirs(this.output, stale);
    await fs.rename(path.join(this.staging, "manifest.json"), path.join(this.output, "manifest.json"));
    return stale.length;
  }

  async close() {
    if (this.staging) await fs.rm(this.staging, { recursive: true, force: true });
    if (this.locked) await fs.rm(this.lockPath, { force: true }).catch(() => {});
    if (this.createdOutput) {
      try {
        if (!(await fs.readdir(this.output)).length) await fs.rmdir(this.output);
      } catch {
        // Leave the directory if it is no longer empty.
      }
    }
  }
}

/** Dry-run sink with the same interface: records paths, writes nothing. */
class NullSink {
  constructor() {
    this.planned = new Set();
  }
  async write(rel) {
    this.planned.add(rel);
  }
  async commit() {
    return 0;
  }
  async close() {}
}

module.exports = { OutputTransaction, NullSink, listManaged, LOCK_NAME, STAGING_PREFIX };
