# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_infidel\quest_infidel\bundle_bd3354e6.es
#
# The highway: the bundle 0xbd3354e6 (slice set 112; no name found for it). Written: the squads
# one run of the live capture shows change after the party enters slice 112, in that order: the
# skiffs; the intro A prefab's first two squads; the drop A prefab's four squads and dropship; the
# drop bounce prefab's two squads and dropship; the drop B prefab's five squads and dropship; the
# drop C prefab's three squads and dropship. Which objective each belongs to and that they are
# placed one after the other, each once the one before is dead, are ours. Not written: the intro A
# prefab's other two squads, the captain's squad, the dreg squads, the skiff pilots' paths and the
# skiff placement trigger, the prefabs' objectives, monitors and volumes, the kill volumes and the
# main objective: one run of the live capture does not show them change and what places them is
# not in the rows.

@activity_bundle(0xbd3354e6)
bool assault_done = false
bool final_done = false
squad sq_skiffs
quest_infidel_prefab2 enc_fa_intro_a
quest_infidel_prefab4_ship enc_fa_drop_a
quest_infidel_prefab2_ship enc_fa_drop_bounce
quest_infidel_prefab5_ship enc_fa_drop_b
quest_infidel_prefab3_ship enc_fa_drop_c

def place_group(squads):
    for sq in squads:
        sq.place()

def place_arrays(groups):
    for group in groups:
        for sq in group:
            sq.place()

def place_squads(squads, groups):
    place_group(squads)
    place_arrays(groups)

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def arrays_dead(groups):
    for group in groups:
        for sq in group:
            if sq.alive_count() > 0:
                return false
    return true

def squads_dead(squads, groups):
    return group_dead(squads) and arrays_dead(groups)

# Place a group (single squads and arrays of squads) and wait for it to be dead.
def fight(squads, groups):
    place_squads(squads, groups)
    sleep_until(squads_dead(squads, groups))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_assault():
    sc_assault.wake()

script sc_assault():
    place_squads([sq_skiffs], [])
    enc_fa_intro_a.place_all()
    sleep_until(enc_fa_intro_a.dead())
    enc_fa_drop_a.place_all()
    sleep_until(enc_fa_drop_a.dead())
    enc_fa_drop_bounce.place_all()
    sleep_until(enc_fa_drop_bounce.dead())
    assault_done = true

def assault_cleared():
    return assault_done

def begin_final():
    sc_final.wake()

script sc_final():
    enc_fa_drop_b.place_all()
    sleep_until(enc_fa_drop_b.dead())
    enc_fa_drop_c.place_all()
    sleep_until(enc_fa_drop_c.dead())
    final_done = true

def final_cleared():
    return final_done
