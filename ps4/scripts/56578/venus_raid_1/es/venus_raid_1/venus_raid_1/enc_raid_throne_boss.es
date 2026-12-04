# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_throne_boss.es
#
# Atheon: the encounter of throne_phase02, in the bundle enc_raid_throne_boss.
# The boss squad (sq_ultra_minotaur, its member __boss), a state machine and a
# stimulus cube (not written), the two dying-light objects, two relics
# (relic_instance_past and relic_instance_future), twelve Oracle stations
# (ultra_minotaur_oracle_future[0..5] and ultra_minotaur_oracle_past[0..5]),
# add squads for the future, the past and the throne's guards, two
# praetorians, harpies in two sets, a harpy cloud and the enrage timer.
# Authored from the row names and the community's description of the D1 raid
# (Destinypedia, unverified): the Timestream teleports players to the past or
# the future, inside the party kills everything and the Oracles (or Prophecy
# of Doom), outside it holds the detained bubbles and the Supplicants, the one
# who comes back with the relic gets Time's Vengeance for thirty seconds of
# damage, and it cycles until Atheon is dead. Our arrangement: Atheon stands
# first; each cycle (three of them: the number is ours, the rows have no
# count) opens the room's gates, raises the future's and the past's adds, a
# praetorian and an Oracle on each side (within the Oracle limit, the same
# open-value fifteen seconds as the Templar's), brings the relics back,
# and closes the gates. The cycles run beside the fight and stop on their own;
# Atheon's death is what ends the encounter. The enrage length 600 s is a
# stand-in (no row and no source has it, and it is not Bungie's value); the
# enrage brings the four enrage harpies. Which squad sits on which side is
# read from the names. Not written: the paradox, lost-in-time, prophecy and
# dying-light hostile objects, the filters, the state machine, the harpy
# missiles (sqg_harpy_missiles, obj_harpy_missiles), the teleport action
# point, the relics' safe zones.

@activity_bundle("enc_raid_throne_boss")
objective obj_ultra_minotaur
objective obj_harpy_missiles
objective obj_future_adds
objective obj_past_adds
objective obj_throne_guards
squad sq_ultra_minotaur
squad_member sq_ultra_minotaur__boss
squad sq_future_adds
squad sq_past_adds
squad sq_praetorian_past
squad sq_praetorian_future
squad sq_harpy_cloud
static_array<squad, 4> sq_harpy_adds
static_array<squad, 4> sq_harpy_enrage_adds
static_array<venus_raid_1_oracle, 6> ultra_minotaur_oracle_future
static_array<venus_raid_1_oracle, 6> ultra_minotaur_oracle_past
venus_raid_1_beam_relic relic_instance_past
venus_raid_1_beam_relic relic_instance_future
object o_dying_light_past
object o_dying_light_future
timer ultra_minotaur_enrage_timer
encounter_handle enc_raid_throne
# stand-in: no row and no source has the length; not Bungie's value
int enrage_seconds = 600
# ours: the number of cycles
int cycles = 3
# open value: the time an Oracle is given
int station_seconds = 15
bool enraged = false
bool atheon_dead = false

def begin():
    sc_atheon.wake()
    sc_cycles.wake()
    sc_enrage.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def harpies():
    return [sq_harpy_adds[0], sq_harpy_adds[1], sq_harpy_adds[2], sq_harpy_adds[3]]

def enrage_harpies():
    return [sq_harpy_enrage_adds[0], sq_harpy_enrage_adds[1], sq_harpy_enrage_adds[2], sq_harpy_enrage_adds[3]]

def station_round(station):
    station.appear()
    sleep_until_timeout(station.destroyed(), station_seconds)
    station.vanish()

script sc_enrage():
    sleep_until(ultra_minotaur_enrage_timer.is_expired())
    enraged = true
    place_group(enrage_harpies(), obj_ultra_minotaur)

# One cycle of the Timestream: out to the past and the future and back.
script sc_cycles():
    sleep_until_timeout(sq_ultra_minotaur__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    for n in range(0, cycles):
        enc_raid_throne.open_gates()
        enc_raid_throne.raise_pillars()
        o_dying_light_past.create()
        o_dying_light_future.create()
        place_group([sq_future_adds], obj_future_adds)
        place_group([sq_past_adds], obj_past_adds)
        place_group([sq_praetorian_future, sq_praetorian_past], obj_throne_guards)
        relic_instance_past.raise()
        relic_instance_future.raise()
        station_round(ultra_minotaur_oracle_future[n])
        station_round(ultra_minotaur_oracle_past[n])
        place_group(harpies(), obj_harpy_missiles)
        sleep_until_timeout(relic_instance_past.returned() and relic_instance_future.returned(), 60)  # open value
        enc_raid_throne.close_gates()

script sc_atheon():
    place_group([sq_ultra_minotaur], obj_ultra_minotaur)
    place_group([sq_harpy_cloud], obj_harpy_missiles)
    ultra_minotaur_enrage_timer.reset(enrage_seconds)
    ultra_minotaur_enrage_timer.start()
    sleep_until_timeout(sq_ultra_minotaur__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_ultra_minotaur__boss.is_alive())
    atheon_dead = true

def cleared():
    return atheon_dead
