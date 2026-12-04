# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_throne_relic.es
#
# The Gatekeepers (INFERRED, weak): the encounter of throne_phase01, in the
# bundle enc_raid_throne_relic. A present, a past and a future side: reinforcement
# and guard squads, a hydra on each side with its warp gate, goblins, clouds, a
# centre pillar, three relics, and forty-odd wave squads in four sets
# (sq_final_<side>_a and _b). Authored from the row names and the community's
# description of the D1 Gatekeepers (Destinypedia, unverified): the first
# Gatekeeper opens two portals, the party fights in the past and the future and
# at the plates outside, the centre Conflux is built, and both relics are
# carried back. Our arrangement: the init waves and the present's hydra first
# (the capture reports pt_present_start 4 s before the hard-wipe window), the
# two portals' hydras with their warp gates and relics next, then the waves of
# each side, the centre pillar last. That this bundle is the Gatekeepers and
# not Atheon's room is inferred from the names (README). Not written: the
# init-defense timer's length (no row has it), the hostile objects, the
# invincibility and dying-light effects, the spawn sequences (defense_intro,
# test_sound), the squad groups and the action points.

@activity_bundle("enc_raid_throne_relic")
objective obj_final_pillar
objective obj_throne_guards
objective obj_throne_future
objective obj_throne_past
objective obj_throne_present
static_array<squad, 6> sq_future_reinf
static_array<squad, 6> sq_past_reinf
static_array<squad, 6> sq_future_present
static_array<squad, 6> sq_past_present
static_array<squad, 4> sq_present_init
static_array<squad, 4> sq_future_goblin
static_array<squad, 2> sq_past_minotaur
squad sq_future_guards
squad sq_past_guards
squad sq_past_hydra
squad sq_present_hydra
squad sq_future_hydra
squad sq_present_goblin
squad sq_present_goblin_1
squad sq_present_cloud
squad sq_future_cloud
squad sq_past_cloud
squad past_warpgate
squad future_warpgate
squad sq_final_future_a00
squad sq_final_future_a01
squad sq_final_future_a02
squad sq_final_future_a03
squad sq_final_future_a04
squad sq_final_future_a05
squad sq_final_future_b00
squad sq_final_future_b01
squad sq_final_future_b02
squad sq_final_future_b03
squad sq_final_future_b04
squad sq_final_future_b05
squad sq_final_past_a00
squad sq_final_past_a01
squad sq_final_past_a02
squad sq_final_past_a03
squad sq_final_past_a04
squad sq_final_past_a05
squad sq_final_past_b00
squad sq_final_past_b01
squad sq_final_past_b02
squad sq_final_past_b03
squad sq_final_past_b04
squad sq_final_past_b05
squad sq_final_present_a00
squad sq_final_present_a01
squad sq_final_present_a02
squad sq_final_present_a03
squad sq_final_present_a04
squad sq_final_present_a05
squad sq_final_present_b00
squad sq_final_present_b01
squad sq_final_present_b02
squad sq_final_present_b03
squad sq_final_present_b04
squad sq_final_present_b05
squad sq_final_init_a00
squad sq_final_init_a01
squad sq_final_init_a02
squad sq_final_init_a03
squad sq_final_init_a04
squad_member sq_present_hydra__hydra
squad_member sq_past_hydra__hydra
squad_member sq_future_hydra__hydra
venus_raid_1_beam_relic past_relic
venus_raid_1_beam_relic present_relic
venus_raid_1_beam_relic future_relic
object o_dying_light_future
object o_dying_light_past
venus_raid_1_conflux final_pillar
trigger_volume tv_present_start
player_trigger pt_present_start bind(tv_present_start)
bool gatekeepers_done = false

def begin():
    sc_gatekeepers.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def init_wave():
    return [sq_final_init_a00, sq_final_init_a01, sq_final_init_a02, sq_final_init_a03, sq_final_init_a04]

def final_present_a():
    return [sq_final_present_a00, sq_final_present_a01, sq_final_present_a02, sq_final_present_a03, sq_final_present_a04, sq_final_present_a05]

def final_present_b():
    return [sq_final_present_b00, sq_final_present_b01, sq_final_present_b02, sq_final_present_b03, sq_final_present_b04, sq_final_present_b05]

def final_past_a():
    return [sq_final_past_a00, sq_final_past_a01, sq_final_past_a02, sq_final_past_a03, sq_final_past_a04, sq_final_past_a05]

def final_past_b():
    return [sq_final_past_b00, sq_final_past_b01, sq_final_past_b02, sq_final_past_b03, sq_final_past_b04, sq_final_past_b05]

def final_future_a():
    return [sq_final_future_a00, sq_final_future_a01, sq_final_future_a02, sq_final_future_a03, sq_final_future_a04, sq_final_future_a05]

def final_future_b():
    return [sq_final_future_b00, sq_final_future_b01, sq_final_future_b02, sq_final_future_b03, sq_final_future_b04, sq_final_future_b05]

def reinforcements(side):
    if side == 0:
        return [sq_past_reinf[0], sq_past_reinf[1], sq_past_reinf[2], sq_past_reinf[3], sq_past_reinf[4], sq_past_reinf[5]]
    return [sq_future_reinf[0], sq_future_reinf[1], sq_future_reinf[2], sq_future_reinf[3], sq_future_reinf[4], sq_future_reinf[5]]

def side_present(side):
    if side == 0:
        return [sq_past_present[0], sq_past_present[1], sq_past_present[2], sq_past_present[3], sq_past_present[4], sq_past_present[5]]
    return [sq_future_present[0], sq_future_present[1], sq_future_present[2], sq_future_present[3], sq_future_present[4], sq_future_present[5]]

def present_init():
    return [sq_present_init[0], sq_present_init[1], sq_present_init[2], sq_present_init[3]]

def goblins():
    return [sq_future_goblin[0], sq_future_goblin[1], sq_future_goblin[2], sq_future_goblin[3], sq_present_goblin, sq_present_goblin_1]

def one_side(side, wave_a, wave_b, hydra, hydra_member, gate, relic, objective_row):
    gate.set_objective(objective_row)
    gate.place()
    place_group([hydra], objective_row)
    place_group(reinforcements(side), objective_row)
    relic.raise()
    place_group(wave_a, objective_row)
    sleep_until(group_dead(wave_a))
    place_group(wave_b, objective_row)
    sleep_until(group_dead(wave_b))
    place_group(side_present(side), objective_row)
    sleep_until_timeout(hydra_member.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not hydra_member.is_alive())
    sleep_until(group_dead(side_present(side)))

script sc_gatekeepers():
    sleep_until(pt_present_start.is_triggered())
    # The first Gatekeeper, outside, with the first waves.
    place_group(present_init(), obj_throne_present)
    place_group(init_wave(), obj_throne_present)
    place_group([sq_present_hydra], obj_throne_present)
    place_group([sq_present_cloud], obj_throne_present)
    sleep_until_timeout(sq_present_hydra__hydra.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_present_hydra__hydra.is_alive())
    sleep_until(group_dead(init_wave()) and group_dead(present_init()))
    # Two portals open: the past and the future, a hydra and a relic in each.
    present_relic.raise()
    o_dying_light_past.create()
    o_dying_light_future.create()
    one_side(0, final_past_a(), final_past_b(), sq_past_hydra, sq_past_hydra__hydra, past_warpgate, past_relic, obj_throne_past)
    one_side(1, final_future_a(), final_future_b(), sq_future_hydra, sq_future_hydra__hydra, future_warpgate, future_relic, obj_throne_future)
    # Outside again: the guards, the goblins, the present's waves and the
    # centre pillar.
    place_group([sq_past_guards, sq_future_guards], obj_throne_guards)
    place_group(goblins(), obj_throne_present)
    place_group([sq_past_cloud, sq_future_cloud], obj_throne_present)
    place_group(sq_past_minotaur, obj_throne_present)
    place_group(final_present_a(), obj_throne_present)
    sleep_until(group_dead(final_present_a()))
    final_pillar.raise()
    place_group(final_present_b(), obj_final_pillar)
    sleep_until(group_dead(final_present_b()) and group_dead(goblins()))
    sleep_until(past_relic.returned())
    sleep_until(future_relic.returned())
    gatekeepers_done = true

def cleared():
    return gatekeepers_done
