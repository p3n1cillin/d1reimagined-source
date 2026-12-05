// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// FNV-1 and the content export reader. The export folder (tools/export-bundles.mjs) comes from the
// first command-line argument or D1_BUNDLES_DIR; nothing is read from anywhere else.
import fs from "node:fs";
import path from "node:path";

export const fnv1 = (s) => {
  let h = 0x811c9dc5;
  for (const c of Buffer.from(s)) {
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= c;
  }
  return h >>> 0;
};

export function bundlesDir() {
  const dir = process.argv[2] ?? process.env.D1_BUNDLES_DIR;
  if (!dir) throw new Error("give the content export folder as the first argument or set D1_BUNDLES_DIR");
  return dir;
}

export const load = (world) => JSON.parse(fs.readFileSync(path.join(bundlesDir(), `${world}.json`), "utf8"));
