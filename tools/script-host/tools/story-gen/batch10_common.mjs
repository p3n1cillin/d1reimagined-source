// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the tenth batch of story missions shares: the ninth batch's builder and class factories, and the wording of a world that has no
// live capture (the order of its phases and objectives is inferred from the row names).
export { CUTSCENE_CLASS } from "./batch6_common.mjs";
export { buildBatch9 as buildBatch10, plainObjective, prefabClass, sections, squadSetClass } from "./batch9_common.mjs";

// The sentence every inferred world's root comment carries.
export const NO_CAPTURE = (how) =>
  `There is no live capture of this world (no run of the live capture, Xbox 360, build 51539, exists for it): the order of its phases, objectives and slices is inferred from the row names (${how}); the way to confirm it is a lab run. Every start slice, objective order and squad assignment here is ours or inferred.`;

// A wait on a squad group in steps: each step places its squads and waits until they are dead.
export const steps = (e, list) => list.map((s) => `    ${e.P(...s)}\n    sleep_until(${e.D(...s)})`).join("\n");
