// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The sixth batch of story missions: The Coming War, Enemy of My Enemy, The Ruling House and Paradox, each in its own spec file.
// Called from gen.mjs.
import { buildBatch6 } from "./batch6_common.mjs";
import { spec as darksnow } from "./darksnow.mjs";
import { spec as omen } from "./omen.mjs";
import { spec as pact } from "./pact.mjs";
import { spec as paradox } from "./paradox.mjs";
import { readmesBatch6 } from "./readme_batch6.mjs";

export function batch6() {
  const stats = {};
  for (const spec of [darksnow, omen, pact, paradox]) stats[spec.world] = buildBatch6(spec);
  readmesBatch6();
  return stats;
}
