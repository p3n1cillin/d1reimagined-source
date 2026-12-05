// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the sixth batch of story missions shares: the cutscene class (from the fourth batch), the objective class for rows that
// carry no phase prefix, and the two touch-ups the strike generator's builder has no option for (a phase's player trigger bound to a
// volume row of another name, and an activity bundle named by its group id in the root).
import fs from "node:fs";
import path from "node:path";
import { build } from "../strike-gen/build.mjs";
import { OUT, objectiveClass } from "../strike-gen/lib.mjs";

export { CUTSCENE_CLASS } from "./batch4_common.mjs";

// Builds one spec, then applies the touch-ups the spec names:
//   binds: { <phase index (0-based)>: [[player trigger, volume], ...] }  the phase declares both rows; the trigger is bound to the volume
//   rootBundle: the group id of a phase bundle no name was found for (the root names it by id)
export function buildBatch6(spec) {
  const stats = build(spec);
  const sub = path.join(OUT, spec.world, "es", spec.world, spec.world);
  for (const [index, pairs] of Object.entries(spec.binds ?? {})) {
    const file = path.join(sub, `${spec.world}_mission${Number(index) + 1}.esp`);
    let text = fs.readFileSync(file, "utf8");
    for (const [pt, tv] of pairs) {
      const line = new RegExp(`^player_trigger ${pt}$`, "m");
      if (!line.test(text)) throw new Error(`${file}: no player_trigger ${pt}`);
      text = text.replace(line, `player_trigger ${pt} bind(${tv})`);
    }
    fs.writeFileSync(file, text);
  }
  if (spec.rootBundle !== undefined) {
    const file = path.join(OUT, spec.world, "es", spec.world, `${spec.world}.es`);
    const text = fs.readFileSync(file, "utf8");
    const quoted = `@activity_bundle("${spec.phaseBundle}")`;
    if (!text.includes(quoted)) throw new Error(`${file}: no ${quoted}`);
    fs.writeFileSync(file, text.replace(quoted, `@activity_bundle(0x${(spec.rootBundle >>> 0).toString(16).padStart(8, "0")})`));
  }
  return stats;
}

// The objective class with an incoming and a completion line and no trigger (the same text the builder writes for such an objective).
export const plainObjective = (world) => objectiveClass(world, { inc: true, comp: true, trig: false, vol: false });
