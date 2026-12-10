// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The eleventh batch of story missions: Fear's Embrace, Bottle the Arc and Shadows at Twilight, each in its own spec file.
// Called from gen.mjs.
import { buildBatch11 } from "./batch11_common.mjs";
import { spec as carbon } from "./carbon.mjs";
import { spec as marathon } from "./marathon_warlock.mjs";
import { spec as microwave } from "./microwave.mjs";
import { readmesBatch11 } from "./readme_batch11.mjs";

export function batch11() {
  const stats = {};
  for (const spec of [microwave, marathon, carbon]) stats[spec.world] = buildBatch11(spec);
  readmesBatch11();
  return stats;
}
