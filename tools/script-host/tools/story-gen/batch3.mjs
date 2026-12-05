// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The third batch of story missions: The Dark Within, The Warmind, The Last Array and The Dark Beyond, each in its own spec
// file. Called from gen.mjs.
import { build } from "../strike-gen/build.mjs";
import { spec as darkBeyond } from "./dark_beyond.mjs";
import { spec as darkWithin } from "./dark_within.mjs";
import { spec as lastArray } from "./last_array.mjs";
import { readmesBatch3 } from "./readme_batch3.mjs";
import { spec as warmind } from "./warmind.mjs";

export function batch3() {
  const stats = {};
  for (const spec of [darkWithin, warmind, lastArray, darkBeyond]) stats[spec.world] = build(spec);
  readmesBatch3();
  return stats;
}
