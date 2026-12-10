// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The twelfth batch of story missions: A Ranger Found, Bound by Fire, A Symbol of Honor and Beauty in Delivery, each in its own spec file.
// Called from gen.mjs.
import { buildBatch11 } from "./batch12_common.mjs";
import { spec as fireworks } from "./fireworks.mjs";
import { spec as hunter } from "./hunter.mjs";
import { readmesBatch12 } from "./readme_batch12.mjs";
import { spec as research } from "./research.mjs";
import { spec as titan } from "./titan.mjs";

export function batch12() {
  const stats = {};
  for (const spec of [hunter, titan, research, fireworks]) stats[spec.world] = buildBatch11(spec);
  readmesBatch12();
  return stats;
}
