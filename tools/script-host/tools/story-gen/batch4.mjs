// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The fourth batch of story missions: The World's Grave, Chamber of Night, A Stranger's Call and Eye of a Gate Lord, each in its own
// spec file. Called from gen.mjs.
import { build } from "../strike-gen/build.mjs";
import { readmesBatch4 } from "./readme_batch4.mjs";
import { spec as moonM3 } from "./moon_m3.mjs";
import { spec as moonM5 } from "./moon_m5.mjs";
import { spec as venusM01 } from "./venus_m01.mjs";
import { spec as venusM07 } from "./venus_m07.mjs";

export function batch4() {
  const stats = {};
  for (const spec of [moonM3, moonM5, venusM01, venusM07]) stats[spec.world] = build(spec);
  readmesBatch4();
  return stats;
}
