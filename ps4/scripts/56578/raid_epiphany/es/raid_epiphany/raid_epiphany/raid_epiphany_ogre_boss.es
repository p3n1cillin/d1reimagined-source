# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_ogre_boss.es
#
# Golgoroth: the encounter of ogre_boss_phase, in bundle 2330447384
# (fnv1("raid_epiphany_ogre_boss")). Shooting the dark artifact wakes him; his
# thrall and wizards and six waves (each with an exploder squad) come at the
# party, and the Taken at a quarter health. Authored from the row names and the
# community description of the D1 raid; which wave is which side is ours. Not
# written: the six hard-mode pools, the Taken blights and the enrage timer
# (README, open items).

@activity_bundle(0x8AE7CE18)
objective obj_ultra_ogre
objective obj_waves_right
objective obj_waves_left
objective obj_thrall
objective obj_thrall_left
objective obj_wizards
squad sq_ultra_ogre
squad_member sq_ultra_ogre__boss
static_array<squad, 6> sq_waves
static_array<squad, 6> sq_exploders
static_array<squad, 4> sq_denial_thrall
static_array<squad, 4> sq_denial_taken_thrall
static_array<squad, 2> sq_wizard
raid_epiphany_ogre_pool boss_pool
object o_zoom_to_object
object o_chamber_spell_controller
sequence seq_wave_callout
player_monitor pm_dark_artifact
bool boss_dead = false
int waves_done = 0

@startup()
script ss_ogre_boss():
    sq_ultra_ogre.set_objective(obj_ultra_ogre)
    for i in range(0, 6):
        if i % 2 == 0:
            sq_waves[i].set_objective(obj_waves_right)
        else:
            sq_waves[i].set_objective(obj_waves_left)
    for i in range(0, 4):
        if i < 2:
            sq_denial_thrall[i].set_objective(obj_thrall)
        else:
            sq_denial_thrall[i].set_objective(obj_thrall_left)
    for sq in sq_wizard:
        sq.set_objective(obj_wizards)

def begin():
    sc_golgoroth.wake()

script sc_golgoroth():
    # The party shoots the dark artifact (community (Destinypedia),
    # unverified: a ceiling orb): he drops in with his thrall and wizards.
    sleep_until(pm_dark_artifact.test_any_inside())
    o_chamber_spell_controller.create()
    sq_ultra_ogre.place()
    for sq in sq_denial_thrall:
        sq.place()
    for sq in sq_wizard:
        sq.place()
    boss_pool.raise()
    seq_wave_callout.start()
    # Six waves, one exploder squad with each (the bundle has six of both).
    for i in range(0, 6):
        sq_waves[i].place()
        sq_exploders[i].place()
        sleep_until(sq_waves[i].alive_count() == 0)
        waves_done = waves_done + 1
    # The Taken join him at about a quarter health (community (Destinypedia),
    # unverified).
    sleep_until(sq_ultra_ogre__boss.get_health_fraction() < 0.25)
    for sq in sq_denial_taken_thrall:
        sq.place()
    sleep_until(not sq_ultra_ogre__boss.is_alive())
    boss_dead = true

def cleared():
    return boss_dead
