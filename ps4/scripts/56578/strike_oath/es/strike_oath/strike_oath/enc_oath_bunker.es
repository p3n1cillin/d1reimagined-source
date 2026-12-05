# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oath\strike_oath\enc_oath_bunker.es
#
# The bunker: the encounter of phase_hubbunker and phase_midboss, in the bundle enc_oath_bunker
# (slice set 32). The Fallen outside the bunker, inside it and in its left and right halls (with a
# melee squad and two snipers), the captain mid-boss with his adds, and the Hive set of all of
# these (the _b squads, a wizard mid-boss and boomers), which is not written. Authored from the
# row names; the order, and which halls come after which, are ours. Not written: the tripwires,
# the bone traps, the nanite colonies, the three seraph turrets, the doors (devices) and their
# monitors except the inner door's, the punisher and the blocker, the ammo drops, the AI
# objectives and squad groups (the rows list no children).

@activity_bundle("enc_oath_bunker")
bool outside_done = false
bool inside_done = false
bool midboss_done = false
trigger_volume tv_inleft_ambush
player_trigger pt_inleft_ambush bind(tv_inleft_ambush)
trigger_volume tv_inright_ambush
player_trigger pt_inright_ambush bind(tv_inright_ambush)
player_monitor pm_inner_door
squad_member sq_oath_midboss__captain
squad sq_oath_outside
squad sq_oath_outside_1
squad sq_oath_outside_2
squad sq_oath_outside_3
squad sq_oath_outside_4
squad sq_oath_outside_5
squad sq_oath_inside
squad sq_oath_inside_1
squad sq_oath_inside_2
squad sq_oath_inleft
squad sq_oath_inleft_1
squad sq_oath_inleft_2
squad sq_oath_inleft_3
squad sq_oath_inleft_melee
squad sq_oath_inright
squad sq_oath_inright_1
squad sq_oath_inright_2
squad sq_oath_inright_sniper
squad sq_oath_inright_sniper_1
squad sq_oath_midboss
squad sq_oath_midadds
squad sq_oath_midadds_1
squad sq_oath_midadds_2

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

def begin_outside():
    sc_outside.wake()

script sc_outside():
    fight([sq_oath_outside, sq_oath_outside_1, sq_oath_outside_2, sq_oath_outside_3, sq_oath_outside_4, sq_oath_outside_5], [])
    outside_done = true

def outside_cleared():
    return outside_done

def begin_inside():
    sc_inside.wake()

# The inside first, then the left hall at its ambush volume and the right hall
# at its own.
script sc_inside():
    fight([sq_oath_inside, sq_oath_inside_1, sq_oath_inside_2], [])
    sleep_until(pt_inleft_ambush.is_triggered())
    fight([sq_oath_inleft, sq_oath_inleft_1, sq_oath_inleft_2, sq_oath_inleft_3, sq_oath_inleft_melee], [])
    sleep_until(pt_inright_ambush.is_triggered())
    fight([sq_oath_inright, sq_oath_inright_1, sq_oath_inright_2, sq_oath_inright_sniper, sq_oath_inright_sniper_1], [])
    inside_done = true

def inside_cleared():
    return inside_done

def at_inner_door():
    return pm_inner_door.test_any_inside()

def begin_midboss():
    sc_midboss.wake()

script sc_midboss():
    place_squads([sq_oath_midboss, sq_oath_midadds, sq_oath_midadds_1, sq_oath_midadds_2], [])
    wait_fall(sq_oath_midboss__captain)
    sleep_until(squads_dead([sq_oath_midadds, sq_oath_midadds_1, sq_oath_midadds_2], []))
    midboss_done = true

def midboss_cleared():
    return midboss_done
