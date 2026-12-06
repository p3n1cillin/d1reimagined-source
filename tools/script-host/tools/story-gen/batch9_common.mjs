// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the ninth batch of story missions shares: the builder, the plain objective class and the sections description of an encounter
// (from the seventh batch) and the class of a prefab that keeps its squads in rows <name>._squad[i] (and a <name>._dropship_squad).
import { HDR, comment } from "../strike-gen/lib.mjs";
import { buildBatch7, plainObjective, sections } from "./batch7_common.mjs";

export { buildBatch7 as buildBatch9, plainObjective, sections };

// The class of a prefab with `count` squads in an array (and a dropship squad when `ship`): [class name, text]. Our name for the class.
// place_all() places every squad; dead() is true once none of them has a body left.
export function prefabClass(world, count, ship) {
  const name = `${world}_prefab${count}${ship ? "_ship" : ""}`;
  const text = `${HDR.trim()}
#
# es\${world}\${name}.esu
#
${comment(`A prefab as the bundle keeps it (rows <name>._squad[0..${count - 1}]${ship ? " and <name>._dropship_squad" : ""}). The script places the squads and waits for them; the prefab's objective, monitor, trigger volume${ship ? ", the dropship's pilot and its entry and exit paths" : ""} are not written. Our name for the class.`)}

static_array<squad, ${count}> _squad
${ship ? "squad _dropship_squad\n" : ""}
def place_all():
    for sq in _squad:
        sq.place()
${ship ? "    _dropship_squad.place()\n" : ""}
def dead():
    for sq in _squad:
        if sq.alive_count() > 0:
            return false
${ship ? "    if _dropship_squad.alive_count() > 0:\n        return false\n" : ""}    return true
`;
  return [name, text];
}

// A class of named squad rows <instance>.<member> (a prefab whose squads have names of their own): [class name, text].
// methods: the text of the class's methods.
export function squadSetClass(world, suffix, members, note, methods) {
  const name = `${world}_${suffix}`;
  const text = `${HDR.trim()}
#
# es\${world}\${name}.esu
#
${comment(`${note} Our name for the class.`)}

${members.map((m) => `squad ${m}`).join("\n")}

${methods}
`;
  return [name, text];
}
