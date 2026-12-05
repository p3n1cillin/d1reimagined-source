// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The seventh batch of story missions: A Kell Rising, Queen's Ransom, Cayde's Stash and Lost to Light, each in its own spec file.
// Called from gen.mjs.
import { buildBatch7 } from "./batch7_common.mjs";
import { spec as deja } from "./deja.mjs";
import { spec as elevator } from "./elevator.mjs";
import { spec as pursuit } from "./pursuit.mjs";
import { readmesBatch7 } from "./readme_batch7.mjs";
import { spec as traitor } from "./traitor.mjs";

export function batch7() {
  const stats = {};
  for (const spec of [pursuit, traitor, elevator, deja]) stats[spec.world] = buildBatch7(spec);
  readmesBatch7();
  return stats;
}
