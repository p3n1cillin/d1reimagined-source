# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_chamber.es
#
# Golgoroth's maze: the encounter of chamber_phase, in bundle 784843709
# (fnv1("raid_epiphany_chamber")). Hive thrall and anchors on each side, the
# artifact guards, and two relic knights (the phase's mini-bosses); the sigil
# door opens when the thrall, the anchors and the relic knights are all dead
# (the bundle has one object monitor for each of those three groups). The
# light buckets, the bombs and the Taken are not written (README, open
# items). Authored from the row names; the order of the groups is ours.

@activity_bundle(0x2EC7C3BD)
objective obj_main
static_array<squad, 2> sq_thrall_left
static_array<squad, 2> sq_thrall_right
static_array<squad, 2> sq_artifact_guards
static_array<squad, 2> sq_anchor_left
static_array<squad, 2> sq_anchor_right
static_array<squad, 2> sq_relic_knight
object o_relic
object o_chamber_spell_controller
player_monitor pm_sigil
bool sigil_open = false

@startup()
script ss_chamber():
    for group in [sq_thrall_left, sq_thrall_right, sq_artifact_guards, sq_anchor_left, sq_anchor_right, sq_relic_knight]:
        for sq in group:
            sq.set_objective(obj_main)

def begin():
    sc_chamber.wake()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def thrall_dead():
    return group_dead(sq_thrall_left) and group_dead(sq_thrall_right)

def anchors_dead():
    return group_dead(sq_anchor_left) and group_dead(sq_anchor_right)

script sc_chamber():
    o_chamber_spell_controller.create()
    o_relic.create()
    for sq in sq_thrall_left:
        sq.place()
    for sq in sq_thrall_right:
        sq.place()
    for sq in sq_artifact_guards:
        sq.place()
    sleep_until(thrall_dead())
    for sq in sq_anchor_left:
        sq.place()
    for sq in sq_anchor_right:
        sq.place()
    sleep_until(anchors_dead())
    # The mini-bosses stand when the party reaches the sigil.
    sleep_until(pm_sigil.test_any_inside())
    for sq in sq_relic_knight:
        sq.place()
    sleep_until(group_dead(sq_relic_knight) and group_dead(sq_artifact_guards))
    sigil_open = true

def cleared():
    return sigil_open
