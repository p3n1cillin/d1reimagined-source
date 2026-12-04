# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_throne.es
#
# The Glass Throne's room: the encounter of throne_phase02 (with Atheon's own
# bundle, enc_raid_throne_boss), in the bundle enc_raid_throne. The throne
# (glass_throne_present, glass_throne_plane), the door, four time gates (a and b,
# past and future), the past and future pillars, two Oracle stations
# (oracle_present_past and oracle_present_future), a minotaur squad for each of
# the past and the future and ten pieces of scenery. Authored from the row
# names and the community's description of Atheon's room (Destinypedia,
# unverified): the Timestream sends players to the past or the future, and
# what stands in each. Our arrangement: the room stands (throne, door, the
# scenery), the gates and the pillars are raised by the boss's cycles through
# open_gates() and raise_pillars(), the two minotaurs come with the pillars,
# and the Oracles stand when the party is in the past and the future. The
# timers (at_p8_future, at_p8_past) are not given a length: the rows have none.
# Not written: the hostile objects, the filters, the Praetorian shields, the
# squad group, the monitors over the present.

@activity_bundle("enc_raid_throne")
objective obj_minotaur
venus_raid_1_time_gate vex_raid_time_gate_past_a
venus_raid_1_time_gate vex_raid_time_gate_past_b
venus_raid_1_time_gate vex_raid_time_gate_future_a
venus_raid_1_time_gate vex_raid_time_gate_future_b
venus_raid_1_pillar past_pillar
venus_raid_1_pillar future_pillar
venus_raid_1_oracle oracle_present_past
venus_raid_1_oracle oracle_present_future
static_array<squad, 1> sq_p_past_minotaur
static_array<squad, 1> sq_p_future_minotaur
object glass_throne_present
object glass_throne_plane
object o_raid_throne_door
object o_ultra_minotaur_fx
static_array<object, 10> dynamic_object_candy

def begin():
    for i in range(0, 10):
        dynamic_object_candy[i].create()
    glass_throne_present.create()
    glass_throne_plane.create()
    o_raid_throne_door.create()

def place_group(squads):
    for sq in squads:
        sq.set_objective(obj_minotaur)
        sq.place()

def open_gates():
    vex_raid_time_gate_past_a.open()
    vex_raid_time_gate_past_b.open()
    vex_raid_time_gate_future_a.open()
    vex_raid_time_gate_future_b.open()
    o_ultra_minotaur_fx.create()

def close_gates():
    vex_raid_time_gate_past_a.close()
    vex_raid_time_gate_past_b.close()
    vex_raid_time_gate_future_a.close()
    vex_raid_time_gate_future_b.close()

def raise_pillars():
    past_pillar.raise()
    future_pillar.raise()
    place_group(sq_p_past_minotaur)
    place_group(sq_p_future_minotaur)

def present_oracles(on):
    if on:
        oracle_present_past.appear()
        oracle_present_future.appear()
    else:
        oracle_present_past.vanish()
        oracle_present_future.vanish()
