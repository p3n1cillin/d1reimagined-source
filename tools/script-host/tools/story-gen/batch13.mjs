// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The thirteenth batch of story missions: The Archon-Slayer and Bad Blood, each in its own spec file. Called from gen.mjs.
import { buildBatch11 } from "./batch13_common.mjs";
import { spec as nightcrawler } from "./nightcrawler.mjs";
import { readmesBatch13 } from "./readme_batch13.mjs";
import { spec as word } from "./word.mjs";

export function batch13() {
  const stats = {};
  for (const spec of [nightcrawler, word]) stats[spec.world] = buildBatch11(spec);
  readmesBatch13();
  return stats;
}
