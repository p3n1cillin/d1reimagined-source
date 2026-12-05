// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The fifth batch of story missions: Exclusion Zone, The Garden's Spire, A Rising Tide and The Black Garden, each in its own
// spec file. Called from gen.mjs.
import { build } from "../strike-gen/build.mjs";
import { readmesBatch5 } from "./readme_batch5.mjs";
import { spec as marsM01 } from "./mars_m01.mjs";
import { spec as marsM05 } from "./mars_m05.mjs";
import { spec as marsM06 } from "./mars_m06.mjs";
import { spec as marsM07 } from "./mars_m07.mjs";

export function batch5() {
  const stats = {};
  for (const spec of [marsM01, marsM05, marsM06, marsM07]) stats[spec.world] = build(spec);
  readmesBatch5();
  return stats;
}
