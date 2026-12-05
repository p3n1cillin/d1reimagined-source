// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The eighth batch of story missions: Last Rites, Outbound Signal, Regicide and Summoner's Circle, each in its own spec file.
// Called from gen.mjs.
import { buildBatch6 } from "./batch6_common.mjs";
import { spec as destroyer } from "./destroyer.mjs";
import { readmesBatch8 } from "./readme_batch8.mjs";
import { spec as souvenir } from "./souvenir.mjs";
import { spec as toaster } from "./toaster.mjs";
import { spec as topknot } from "./topknot.mjs";

export function batch8() {
  const stats = {};
  for (const spec of [souvenir, toaster, topknot, destroyer]) stats[spec.world] = buildBatch6(spec);
  readmesBatch8();
  return stats;
}
