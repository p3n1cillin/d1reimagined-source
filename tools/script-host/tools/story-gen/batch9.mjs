// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The ninth batch of story missions: Restoration, Fist of Crota, The Silent Fang and Wolves' Gambit, each in its own spec file.
// Called from gen.mjs.
import { buildBatch9 } from "./batch9_common.mjs";
import { spec as bonzo } from "./bonzo.mjs";
import { spec as infidel } from "./infidel.mjs";
import { readmesBatch9 } from "./readme_batch9.mjs";
import { spec as restoration } from "./restoration.mjs";
import { spec as safari } from "./safari.mjs";

export function batch9() {
  const stats = {};
  for (const spec of [restoration, bonzo, infidel, safari]) stats[spec.world] = buildBatch9(spec);
  readmesBatch9();
  return stats;
}
