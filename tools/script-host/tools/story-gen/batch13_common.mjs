// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the thirteenth batch of story missions shares: the twelfth batch's builder and wording (neither world has a live capture), the prefab
// class of a squad array with a dropship (the ninth batch's) and the objective wording of a bare player objective.
export { CUTSCENE_CLASS, NO_CAPTURE, buildBatch11, plainObjective, sections } from "./batch12_common.mjs";
export { prefabClass, squadSetClass } from "./batch10_common.mjs";

// The two helpers a phase file calls on a player objective row that has no sub-rows (the objective row itself).
export const SHOW = `def show(o):
    o.set_incoming()
    o.set_active()

def done(o):
    o.set_complete()
    o.clear()`;
