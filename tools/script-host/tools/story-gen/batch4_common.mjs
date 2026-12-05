// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the fourth batch of story missions shares: the cutscene class (a cinematic row a phase plays and waits on) and
// the object-pair class (an object with its object filter, placed by the script).
import { HDR, comment } from "../strike-gen/lib.mjs";

export const CUTSCENE_CLASS = (world) => `${HDR.trim()}
#
# es\\${world}\\${world}_cutscene.esu
#
${comment(`A cutscene as the bundle keeps it (row <group>._cinematic). Plays for the party and is done once every player has watched or skipped it. Our name for the class.`)}

cinematic _cinematic

def play():
    _cinematic.start()

def done():
    return _cinematic.is_done()
`;

export const OBJECT_PAIR_CLASS = (world, what) => `${HDR.trim()}
#
# es\\${world}\\${world}_block.esu
#
${comment(`An object and its object filter as the bundle keeps them (rows <name>._object and <name>._object_filter). ${what} The script places the object; what the filter does is not written. Our name for the class.`)}

object _object
object_filter _object_filter

def arm():
    _object.create()
`;
