# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_elevator\mission_elevator\bundle_9d6d5f70.es
#
# The ball: the bundle 0x9d6d5f70 (slice set 8; no name found for it). Written: the squads one run
# of the live capture shows change, in that order: the elevator squad; the second ambush sniper
# with the lower ambush squad, then the third ambush sniper with the anchor ambush squad; the
# Taken mid squads 1 and 2, the mid snipers (lower, upper), the mid anchor and the Fallen mid
# squad; the two Fallen ring squads and the ring sniper; the first then the second phalanx ring
# squad; the lift sniper, lift squad, lift anchor and boss-kill squad; the boss squad; the three
# psion boss squads; the boss snipers (centre, left, right); the ten triggers with volumes it
# crosses (the elevator, ambush, mid-section, ring, lift, knight-ring, Taken-ring,
# remove-elevator-squad and boss triggers and pt_ketch_peace_out), declared; and the shade
# performance, declared and not driven (its verbs are not in the rows). Not written: the first
# ambush sniper, the elevator objects, the ball elevators' devices, objects and monitors, the
# panels and crate devices, the ultra invulnerability hop-on and filters, the Taken fx object, the
# teleport point, the ketch monitor, the spawn overrides and the squad groups: one run of the live
# capture does not show them change and what places them is not in the rows. That the squads of a
# group belong to the trigger named for them is inferred from the row names (open).

@activity_bundle(0x9d6d5f70)
bool bridge_done = false
bool gantry_done = false
bool ring_done = false
bool boss_done = false
trigger_volume elevator_spawn_volume
player_trigger elevator_spawn_trigger bind(elevator_spawn_volume)
trigger_volume ambush_volume
player_trigger ambush_trigger bind(ambush_volume)
trigger_volume midsecton_spawn_volume
player_trigger midsecton_spawn_trigger bind(midsecton_spawn_volume)
trigger_volume spawn_ring_volume
player_trigger spawn_ring_trigger bind(spawn_ring_volume)
trigger_volume knight_ring_spawn_volume
player_trigger knight_ring_spawn_trigger bind(knight_ring_spawn_volume)
trigger_volume taken_ring_spawn_volume
player_trigger taken_ring_spawn_trigger bind(taken_ring_spawn_volume)
trigger_volume lift_spawn_volume
player_trigger lift_spawn_trigger bind(lift_spawn_volume)
trigger_volume remove_elevator_squad_volume
player_trigger remove_elevator_squad_trigger bind(remove_elevator_squad_volume)
trigger_volume boss_volume
player_trigger boss_trigger bind(boss_volume)
trigger_volume tv_ketch_peace_out
player_trigger pt_ketch_peace_out bind(tv_ketch_peace_out)
performance shade_machine
squad elevator_squad
squad sniper_ambush_squad02
squad lower_ambush_squad
squad sniper_ambush_squad03
squad anchor_ambush_squad
squad taken_mid_squad01
squad taken_mid_squad02
squad sniper_mid_lower_squad
squad sniper_mid_upper_squad
squad anchor_mid_squad
squad fallen_mid_squad
squad fallen_ring_squad01
squad fallen_ring_squad02
squad sniper_ring_squad
squad phalanx_ring_squad01
squad phalanx_ring_squad02
squad lift_sniper_squad
squad lift_squad
squad lift_anchor_squad
squad boss_kill_squad
squad boss_squad
squad psion_boss_squad01
squad psion_boss_squad02
squad psion_boss_squad03
squad sniper_boss_center_squad
squad sniper_boss_left_squad
squad sniper_boss_right_squad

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

def begin_bridge():
    sc_bridge.wake()

script sc_bridge():
    sleep_until(elevator_spawn_trigger.is_triggered())
    place_squads([elevator_squad], [])
    sleep_until(ambush_trigger.is_triggered())
    place_squads([sniper_ambush_squad02, lower_ambush_squad], [])
    place_squads([sniper_ambush_squad03, anchor_ambush_squad], [])
    bridge_done = true

def bridge_cleared():
    return bridge_done

def begin_gantry():
    sc_gantry.wake()

script sc_gantry():
    sleep_until(midsecton_spawn_trigger.is_triggered())
    place_squads([taken_mid_squad01, taken_mid_squad02, sniper_mid_lower_squad, sniper_mid_upper_squad, anchor_mid_squad, fallen_mid_squad], [])
    sleep_until(squads_dead([taken_mid_squad01, taken_mid_squad02, sniper_mid_lower_squad, sniper_mid_upper_squad, anchor_mid_squad, fallen_mid_squad], []))
    gantry_done = true

def gantry_cleared():
    return gantry_done

def begin_ring():
    sc_ring.wake()

script sc_ring():
    sleep_until(spawn_ring_trigger.is_triggered())
    place_squads([fallen_ring_squad01, fallen_ring_squad02, sniper_ring_squad], [])
    sleep_until(knight_ring_spawn_trigger.is_triggered())
    place_squads([phalanx_ring_squad01], [])
    sleep_until(taken_ring_spawn_trigger.is_triggered())
    place_squads([phalanx_ring_squad02], [])
    sleep_until(lift_spawn_trigger.is_triggered())
    place_squads([lift_sniper_squad, lift_squad, lift_anchor_squad, boss_kill_squad], [])
    ring_done = true

def ring_cleared():
    return ring_done

def begin_boss():
    sc_boss.wake()

script sc_boss():
    sleep_until(boss_trigger.is_triggered())
    place_squads([boss_squad], [])
    place_squads([psion_boss_squad01, psion_boss_squad02, psion_boss_squad03], [])
    place_squads([sniper_boss_center_squad, sniper_boss_left_squad, sniper_boss_right_squad], [])
    sleep_until(squads_dead([boss_squad], []))
    boss_done = true

def boss_cleared():
    return boss_done
