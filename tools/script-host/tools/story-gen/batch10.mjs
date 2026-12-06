// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The tenth batch of story missions: A Guardian Rises, Ritual of Sacrifice and the five Rise of Iron missions, each in its own spec file.
// Called from gen.mjs.
import { buildBatch10 } from "./batch10_common.mjs";
import { readmesBatch10 } from "./readme_batch10.mjs";
import { spec as agr } from "./agr.mjs";
import { spec as beagle } from "./beagle.mjs";
import { spec as hound } from "./hound.mjs";
import { spec as mutt } from "./mutt.mjs";
import { spec as pitbull } from "./pitbull.mjs";
import { spec as pug } from "./pug.mjs";
import { spec as screw } from "./screw.mjs";

export function batch10() {
  const stats = {};
  for (const spec of [agr, screw, pug, beagle, hound, mutt, pitbull]) stats[spec.world] = buildBatch10(spec);
  readmesBatch10();
  return stats;
}
