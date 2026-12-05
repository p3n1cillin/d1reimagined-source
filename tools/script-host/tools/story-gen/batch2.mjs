// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The second batch of story missions: Siege of the Warmind, The Wakening, The Dreadnaught and The Promethean Code, each in its own
// spec file. Called from gen.mjs.
import { build } from "../strike-gen/build.mjs";
import { spec as dreadnaught } from "./dreadnaught.mjs";
import { spec as promethean } from "./promethean.mjs";
import { readmesBatch2 } from "./readme_batch2.mjs";
import { spec as siege } from "./siege.mjs";
import { spec as wakening } from "./wakening.mjs";

export function batch2() {
  const stats = {};
  for (const spec of [siege, wakening, dreadnaught, promethean]) stats[spec.world] = build(spec);
  readmesBatch2();
  return stats;
}
