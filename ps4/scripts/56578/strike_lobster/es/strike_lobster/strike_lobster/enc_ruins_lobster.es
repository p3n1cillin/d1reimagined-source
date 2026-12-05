# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_lobster\strike_lobster\enc_ruins_lobster.es
#
# The ruins: the encounter of ruins_phase, in the bundle enc_ruins_lobster (slice set 216, the
# region vex_ruins). The four ledge squads, the three warp storms (members __storm), the nine
# strike squads (sq_strike01_4, _6, _8 and the same for 02 and 03) and the boss (squad sq_boss,
# member __ultra_hydra) with its six guards. Every squad also has a _taken copy (the plain set is
# placed, ours). Authored from the row names; the order, and which squad belongs to which
# objective, are ours. Not written: the four Blight prefabs, the relics (four objects with their
# filters and shatter and well hop-ons), the three wells of light with their monitors and volumes,
# the four Vex block doors and their objects, the ring, aperture, step and Taken area-effect
# objects, the mines, the turret prefab, the ammo drops, the candy objects, the quarantine and
# numbered monitors and volumes, the boss's invincibility, shield and void-mark hop-ons, the safe
# volume and the AI objectives.

@activity_bundle("enc_ruins_lobster")
bool ledge_done = false
bool waves_done = false
bool boss_done = false
trigger_volume tv_ledge
player_trigger pt_ledge bind(tv_ledge)
trigger_volume tv_kickoff
player_trigger pt_kickoff bind(tv_kickoff)
squad_member sq_boss__ultra_hydra
squad_member warpstorm01__storm
squad_member warpstorm02__storm
squad_member warpstorm03__storm
squad sq_ruins_ledge01
squad sq_ruins_ledge02
squad sq_ruins_ledge03
squad sq_ruins_ledge04
squad warpstorm01
squad warpstorm02
squad warpstorm03
squad sq_strike01_4
squad sq_strike01_6
squad sq_strike01_8
squad sq_strike02_4
squad sq_strike02_6
squad sq_strike02_8
squad sq_strike03_4
squad sq_strike03_6
squad sq_strike03_8
squad sq_boss
squad sq_boss_guard01
squad sq_boss_guard02
squad sq_boss_guard03
squad sq_boss_guard04
squad sq_boss_guard05
squad sq_boss_guard06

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

def begin_ledge():
    sc_ledge.wake()

script sc_ledge():
    sleep_until(pt_ledge.is_triggered())
    fight([sq_ruins_ledge01, sq_ruins_ledge02, sq_ruins_ledge03, sq_ruins_ledge04], [])
    ledge_done = true

def ledge_cleared():
    return ledge_done

def begin_waves():
    sc_waves.wake()

# The kick-off volume releases the warp storms and the three strike waves, one after the other.
script sc_waves():
    sleep_until(pt_kickoff.is_triggered())
    fight([warpstorm01, warpstorm02, warpstorm03], [])
    fight([sq_strike01_4, sq_strike01_6, sq_strike01_8], [])
    fight([sq_strike02_4, sq_strike02_6, sq_strike02_8], [])
    fight([sq_strike03_4, sq_strike03_6, sq_strike03_8], [])
    waves_done = true

def waves_cleared():
    return waves_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    place_squads([sq_boss, sq_boss_guard01, sq_boss_guard02, sq_boss_guard03, sq_boss_guard04, sq_boss_guard05, sq_boss_guard06], [])
    wait_fall(sq_boss__ultra_hydra)
    sleep_until(squads_dead([sq_boss, sq_boss_guard01, sq_boss_guard02, sq_boss_guard03, sq_boss_guard04, sq_boss_guard05, sq_boss_guard06], []))
    boss_done = true

def boss_cleared():
    return boss_done
