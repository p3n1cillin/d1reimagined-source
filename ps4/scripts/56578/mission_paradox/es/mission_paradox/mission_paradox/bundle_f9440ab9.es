# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_paradox\mission_paradox\bundle_f9440ab9.es
#
# The pit: the bundle 0xf9440ab9 (slice set 136; no name found for it). Written: the squads one
# run of the live capture shows change, in that order: the sniper and boss squads with the first
# wave's forward and rear squads; the second wave's assault and sniper squads, then its rear
# squads; the third wave's forward squads, then its rear squads; the fourth wave's hobgoblin and
# minotaur squads; and the chase trigger it crosses (wave_4_chase_trigger), declared. Not written:
# the boss squads and spawn squads of waves 2 to 4 (wave_N_boss_squad_spawn), the shield
# generators, the detain applicator, the Taken fx object, the door, the hop-ons and filter of the
# shield, the blight spawners, the boss performance, look trigger and teleport and chase points,
# the AI objective and its advance row: one run of the live capture does not show them change and
# what places them is not in the rows.

@activity_bundle(0xf9440ab9)
bool waves_done = false
trigger_volume wave_4_chase_volume
player_trigger wave_4_chase_trigger bind(wave_4_chase_volume)
squad sniper_squad
squad boss_squad
static_array<squad, 2> wave_1_forward_squads
static_array<squad, 2> wave_1_rear_squads
squad wave_2_forward_assault_squad
squad wave_2_forward_sniper_squad
static_array<squad, 2> wave_2_rear_squads
static_array<squad, 2> wave_3_forward_squads
static_array<squad, 2> wave_3_rear_squads
static_array<squad, 2> wave_4_hobgoblin_squads
static_array<squad, 2> wave_4_minotaur_squads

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

def begin_waves():
    sc_waves.wake()

# The squads in the order one run of the live capture shows them change; the placement and the wait between waves are ours, the order is capture.
script sc_waves():
    sniper_squad.place()
    boss_squad.place()
    wave_1_forward_squads[0].place()
    wave_1_forward_squads[1].place()
    wave_1_rear_squads[0].place()
    wave_1_rear_squads[1].place()
    sleep_until(squads_dead([sniper_squad, wave_1_forward_squads[0], wave_1_forward_squads[1], wave_1_rear_squads[0], wave_1_rear_squads[1]], []))
    wave_2_forward_assault_squad.place()
    wave_2_forward_sniper_squad.place()
    sleep_until(squads_dead([wave_2_forward_assault_squad, wave_2_forward_sniper_squad], []))
    wave_2_rear_squads[0].place()
    wave_2_rear_squads[1].place()
    sleep_until(squads_dead([wave_2_rear_squads[0], wave_2_rear_squads[1]], []))
    wave_3_forward_squads[0].place()
    wave_3_forward_squads[1].place()
    sleep_until(squads_dead([wave_3_forward_squads[0], wave_3_forward_squads[1]], []))
    wave_3_rear_squads[0].place()
    wave_3_rear_squads[1].place()
    sleep_until(squads_dead([wave_3_rear_squads[0], wave_3_rear_squads[1]], []))
    sleep_until(wave_4_chase_trigger.is_triggered())
    wave_4_hobgoblin_squads[0].place()
    wave_4_hobgoblin_squads[1].place()
    wave_4_minotaur_squads[0].place()
    wave_4_minotaur_squads[1].place()
    sleep_until(squads_dead([wave_4_hobgoblin_squads[0], wave_4_hobgoblin_squads[1], wave_4_minotaur_squads[0], wave_4_minotaur_squads[1]], []))
    waves_done = true

def waves_cleared():
    return waves_done

def boss_dead():
    return squads_dead([boss_squad], [])
