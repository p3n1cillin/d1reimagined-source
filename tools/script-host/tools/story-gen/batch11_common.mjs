// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the eleventh batch of story missions shares: the tenth batch's builder and wording, the wording of a world whose live capture backs
// only its identity and start slice, and one touch-up the builder has no option for (a phase's player monitor bound to a volume row).
import fs from "node:fs";
import path from "node:path";
import { OUT } from "../strike-gen/lib.mjs";
import { buildBatch10 } from "./batch10_common.mjs";

export { CUTSCENE_CLASS, plainObjective, sections } from "./batch10_common.mjs";

// The sentence every world's root comment carries: what the live capture backs and what it does not.
export const CAPTURE_IDENTITY = (how) =>
  `There is one live capture of this world (Xbox 360, build 51539); it backs only the world's identity and its start slice. No objective timeline was taken from it: the order of the phases, objectives and slices is inferred from the row names (${how}); the way to confirm it is a lab run. Every objective order and squad assignment here is ours or inferred.`;

// Builds one spec, then binds the player monitors the spec names:
//   mbinds: { <phase index (0-based)>: [[player monitor, volume], ...] }  the phase declares both rows; the monitor is bound to the volume
export function buildBatch11(spec) {
  const stats = buildBatch10(spec);
  const sub = path.join(OUT, spec.world, "es", spec.world, spec.world);
  for (const [index, pairs] of Object.entries(spec.mbinds ?? {})) {
    const file = path.join(sub, `${spec.world}_mission${Number(index) + 1}.esp`);
    let text = fs.readFileSync(file, "utf8");
    for (const [pm, tv] of pairs) {
      const line = new RegExp(`^player_monitor ${pm}$`, "m");
      if (!line.test(text)) throw new Error(`${file}: no player_monitor ${pm}`);
      text = text.replace(line, `player_monitor ${pm} bind(${tv})`);
    }
    fs.writeFileSync(file, text);
  }
  return stats;
}
