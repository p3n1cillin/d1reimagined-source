# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_word\mission_word\bundle_7af7ed6c.es
#
# The fortress: the bundle 0x7af7ed6c (slice set 48; no name found for it). Written: the squads
# (four defense, three sniper and three exploder squads, the miniboss and his posse, the hive
# surprise squad and the dropship), the intel object, the two triggers with their volumes
# (pt_release_enemies and pt_dropship) and the hideout monitor with its volume. The order and
# which trigger gates which group (the defenses on pt_release_enemies, the dropship on
# pt_dropship; inferred from the names) are ours. Not written: the siva hop-on and filter and the
# three tendril clouds, the intel's global, the fortress objective, the squad groups, the
# dropship's paths, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0x7af7ed6c)
bool defenses_done = false
bool surprise_done = false
trigger_volume tv_release_enemies
player_trigger pt_release_enemies bind(tv_release_enemies)
trigger_volume tv_dropship
player_trigger pt_dropship bind(tv_dropship)
object o_gl_intel
static_array<squad, 4> sq_fallen_defense
static_array<squad, 3> sq_fallen_sniper
static_array<squad, 3> sq_fallen_exploder
squad sq_miniboss_posse
squad sq_miniboss
squad sq_dropship
squad sq_hive_surprise
trigger_volume tv_hideout
player_monitor pm_hideout bind(tv_hideout)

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

def begin_defenses():
    sc_defenses.wake()

script sc_defenses():
    sleep_until(pt_release_enemies.is_triggered())
    place_squads([], [sq_fallen_defense])
    sleep_until(squads_dead([], [sq_fallen_defense]))
    place_squads([], [sq_fallen_sniper])
    sleep_until(squads_dead([], [sq_fallen_sniper]))
    place_squads([], [sq_fallen_exploder])
    sleep_until(squads_dead([], [sq_fallen_exploder]))
    place_squads([sq_miniboss_posse], [])
    sleep_until(squads_dead([sq_miniboss_posse], []))
    place_squads([sq_miniboss], [])
    sleep_until(squads_dead([sq_miniboss], []))
    defenses_done = true

def defenses_cleared():
    return defenses_done

def begin_surprise():
    sc_surprise.wake()

script sc_surprise():
    sleep_until(pt_dropship.is_triggered())
    place_squads([sq_dropship, sq_hive_surprise], [])
    sleep_until(squads_dead([sq_dropship, sq_hive_surprise], []))
    surprise_done = true

def surprise_cleared():
    return surprise_done

def arm_intel():
    o_gl_intel.create()

def hideout_reached():
    return pm_hideout.test_any_inside()
