# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_scepter.es
#
# Daughters of Oryx: the encounter of scepter_phase, in bundle 2305676453
# (fnv1("raid_epiphany_scepter")). Two twins, four ziggurats with their rings
# of floating platforms, the snipers, the thrall and the turrets. Each run
# builds a ring for the party member torn out of the world and ends when the
# run's Daughter dies or the minute is up; runs alternate between the twins
# until both are dead. Authored from the row names and the community
# description of the D1 raid. Not written: the Taken Vandal (a blight spawn),
# the death squads, the darkness-mode volumes and the knockback pads
# (README, open items).

@activity_bundle(0x896DD4A5)
objective obj_main
squad sq_twin1
squad_member sq_twin1__twin1
squad sq_twin2
squad_member sq_twin2__twin2
static_array<squad, 4> sq_thrall_glyph
static_array<squad, 3> sq_turrets
static_array<squad, 3> sq_death_squad
raid_epiphany_platforms scepter_platforms
raid_epiphany_sniper_nest scepter_sniper
object o_test_relic
object o_twin_knockback_a
object o_twin_knockback_b
object no_twin_a_wipe
object no_twin_b_wipe
object no_taken_fx
player_monitor pm_twin_knockback_a
player_monitor pm_twin_knockback_b
player_trigger pt_encounter_start
player_trigger pt_reapply_twin_auras
# community (Destinypedia), unverified: a one-minute timer per run
real run_seconds = 60
bool twins_dead = false
int runs_done = 0

@startup()
script ss_scepter():
    sq_twin1.set_objective(obj_main)
    sq_twin2.set_objective(obj_main)
    for sq in sq_thrall_glyph:
        sq.set_objective(obj_main)
    for sq in sq_turrets:
        sq.set_objective(obj_main)

def begin():
    sc_daughters.wake()

def twin_dead(n):
    if n == 0:
        return not sq_twin1__twin1.is_alive()
    return not sq_twin2__twin2.is_alive()

script sc_daughters():
    sleep_until(pt_encounter_start.is_triggered())
    sq_twin1.place()
    sq_twin2.place()
    for sq in sq_turrets:
        sq.place()
    scepter_sniper.raise()
    # One run per ziggurat in turn (the plates go counter-clockwise in the
    # community text: community (Destinypedia), unverified; the order of the
    # rows is ours). Odd runs steal from Ir Anuk and even runs from Ir Halak
    # (the same text); sq_twin1 is read as the first. A run ends at the
    # Daughter's death or the minute; once every ring has had its run the
    # twins have to be dead.
    for ring in range(0, 4):
        if twin_dead(0) and twin_dead(1):
            break
        scepter_platforms.raise_ziggurat(ring)
        sleep_until(scepter_platforms.ziggurat[ring].held())
        scepter_platforms.build_ring(ring)
        scepter_platforms.light_ring(ring)
        sq_thrall_glyph[ring].place()
        target = runs_done % 2
        if twin_dead(target):
            target = 1 - target
        sleep_until_timeout(twin_dead(target), run_seconds)
        runs_done = runs_done + 1
    sleep_until(twin_dead(0) and twin_dead(1))
    twins_dead = true

def cleared():
    return twins_dead
