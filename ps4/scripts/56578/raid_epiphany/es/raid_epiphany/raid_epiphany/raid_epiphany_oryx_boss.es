# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_oryx_boss.es
#
# Oryx: the encounter of oryx_boss_phase, in bundle 417565447
# (fnv1("raid_epiphany_oryx_boss")). Five platform cycles (a Light-Eater ogre
# and its adds, then the aura knight, then the party on the platform's sigil),
# the Blight and the Shade of Oryx between the third and the fourth, and the
# final stand. Authored from the row names and the community description of
# the D1 raid. Where the Blight falls among the five cycles is ours; only
# "at half health" is the community's. Not written: the berserker knights
# (Hard only), the lurks, the skivers and chimeras' waves, the missile barrage,
# the dropship, the portals and the enrage timer (README, open items).

@activity_bundle(0x18E38B07)
objective obj_bomb_ogres
objective obj_berserker_knights
objective obj_aura_knights
objective obj_anchor_adds
static_array<squad, 4> sq_bomb_ogre
static_array<squad, 4> sq_anchor_add
squad sq_aura_knight
raid_epiphany_aura_spawner aura_knight_spawner
raid_epiphany_oryx oryx
raid_epiphany_platforms platforms
object o_zoom_to_object
object o_test_relic
player_trigger pt_start_encounter
timer enrage_timer
bool oryx_dead = false
int cycles_done = 0

@startup()
script ss_oryx_boss():
    for sq in sq_bomb_ogre:
        sq.set_objective(obj_bomb_ogres)
    for sq in sq_anchor_add:
        sq.set_objective(obj_anchor_adds)
    sq_aura_knight.set_objective(obj_aura_knights)

def begin():
    sc_oryx.wake()

# One cycle on platform n: its ogre and adds, the aura knight, the stand on
# the platform's sigil (the party in the aura), and the orbs the ogre leaves.
# `again` is true when the platform or the aura knight has already run:
# a squad that was placed is brought back with respawn() (NATIVES.md: "brings
# the squad back up to the number that were placed"), never placed twice.
def cycle(n, again, aura_again):
    if again:
        sq_bomb_ogre[n].respawn()
        sq_anchor_add[n].respawn()
    else:
        platforms.raise_ziggurat(n)
        platforms.build_ring(n)
        sq_bomb_ogre[n].place()
        sq_anchor_add[n].place()
    sleep_until(sq_bomb_ogre[n].alive_count() == 0)
    platforms.light_ring(n)
    if aura_again:
        aura_knight_spawner.respawn()
    else:
        aura_knight_spawner.spawn()
    sleep_until(aura_knight_spawner.is_clear())
    sleep_until(platforms.ziggurat[n].held())
    cycles_done = cycles_done + 1

script sc_oryx():
    sleep_until(pt_start_encounter.is_triggered())
    o_test_relic.create()
    oryx.stand()
    for n in range(0, 3):
        cycle(n, false, n > 0)
    # At half his health the Blight pulls the party in (community
    # (Destinypedia), unverified) and the Shade of Oryx stands.
    sleep_until(oryx.health() < 0.5)
    oryx.pocket_dimension.open()
    sleep_until(oryx.pocket_dimension.shade_dead())
    oryx.pocket_dimension.close()
    # Five phases in all (community (Destinypedia), unverified). Four platforms
    # come from the rows; which platform the fifth cycle uses is our guess:
    # cycle 4 takes the fourth, and the fifth wraps to the first, whose ogre,
    # adds and aura knight are respawned, not placed again.
    cycle(3, false, true)
    cycle(0, true, true)
    sleep_until(oryx.is_dead())
    oryx_dead = true

def cleared():
    return oryx_dead
