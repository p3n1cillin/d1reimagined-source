# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_starfish\strike_starfish\enc_ship_starfish.es
#
# The ship: the encounter of phase05 and phase06, in the bundle enc_ship_starfish (slice set 120).
# The ship's Fallen, the sweeper and two anti-cheese squads (the guards), and the boss fight: the
# servitor (squad sq_bossbattle_boss01, member __servitor), two reinforcement squads, a dropship
# with two drop squads, four shank squads and the three cannons (arc, solar, void) with their
# supports. Authored from the row names; which squads are the guards and which the boss's is ours
# (the rows say neither). Not written: the servitor's shield and invulnerability hop-ons, the soul
# effects, the teleport points, the arena entry volume, the pit and air kill volumes, the
# quarantine volume, the cheese-test monitors, the tendril clouds, the stim and ammo drops, the AI
# objectives and the squad groups (the rows list no children).

@activity_bundle("enc_ship_starfish")
bool guards_done = false
bool boss_done = false
squad_member sq_bossbattle_boss01__servitor
squad sq_bossbattle_fallen01
squad sq_bossbattle_fallen02
squad sq_bossbattle_fallen03
squad sq_bossbattle_fallen04
squad sq_bossbattle_sweeper01
squad sq_bossbattle_anticheese01
squad sq_bossbattle_anticheese02
squad sq_bossbattle_boss01
squad sq_bossbattle_shanks01
squad sq_bossbattle_shanks02
squad sq_bossbattle_shanks03
squad sq_bossbattle_shanks04
squad sq_bossbattle_reinf01
squad sq_bossbattle_reinf02
squad sq_dropship_fallen01
squad sq_bossbattle_dropsquad01
squad sq_bossbattle_dropsquad02
squad sq_arc_cannon
squad sq_solar_cannon
squad sq_void_cannon
squad sq_arc_cannon_1
squad sq_solar_cannon_1
squad sq_void_cannon_1
squad sq_bossbattle_cannon_support_a1
squad sq_bossbattle_cannon_support_a2
squad sq_bossbattle_cannon_support_s1
squad sq_bossbattle_cannon_support_s2
squad sq_bossbattle_cannon_support_v1
squad sq_bossbattle_cannon_support_v2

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

def begin_guards():
    sc_guards.wake()

script sc_guards():
    fight([sq_bossbattle_fallen01, sq_bossbattle_fallen02, sq_bossbattle_fallen03, sq_bossbattle_fallen04, sq_bossbattle_sweeper01, sq_bossbattle_anticheese01, sq_bossbattle_anticheese02], [])
    guards_done = true

def guards_cleared():
    return guards_done

def begin_boss():
    sc_boss.wake()

# The servitor with its shanks and reinforcements, the dropship and the cannons;
# the boss is down when the servitor falls and the rest is dead.
script sc_boss():
    place_squads([sq_bossbattle_boss01, sq_bossbattle_shanks01, sq_bossbattle_shanks02, sq_bossbattle_shanks03, sq_bossbattle_shanks04, sq_bossbattle_reinf01, sq_bossbattle_reinf02], [])
    fight([sq_dropship_fallen01, sq_bossbattle_dropsquad01, sq_bossbattle_dropsquad02], [])
    fight([sq_arc_cannon, sq_solar_cannon, sq_void_cannon, sq_arc_cannon_1, sq_solar_cannon_1, sq_void_cannon_1, sq_bossbattle_cannon_support_a1, sq_bossbattle_cannon_support_a2, sq_bossbattle_cannon_support_s1, sq_bossbattle_cannon_support_s2, sq_bossbattle_cannon_support_v1, sq_bossbattle_cannon_support_v2], [])
    wait_fall(sq_bossbattle_boss01__servitor)
    sleep_until(squads_dead([sq_bossbattle_boss01, sq_bossbattle_shanks01, sq_bossbattle_shanks02, sq_bossbattle_shanks03, sq_bossbattle_shanks04, sq_bossbattle_reinf01, sq_bossbattle_reinf02], []))
    boss_done = true

def boss_cleared():
    return boss_done
