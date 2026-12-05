# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_overlord\strike_overlord\enc_hold_overlord.es
#
# The hold: the encounter of hold_goto, hold_door and hold_tank, in the bundle whose group id is
# 0xeff1b0c8 (slice set 96, region hold; its name was not found, so the file name is ours and
# the bundle is written as its hash). The engine bay squads, the hall squads and the firing
# line, then the tank with its guards, its three rounds of adds and the two named squads. The
# Taken variants (names ending in _taken) and the Taken turrets and goto-deck squads are not
# placed. Authored from the row names (the bundle's objectives are objective_overlord_hold,
# _door_to_tank and _goto_deck, in this order); the order of the squads is ours. Not written:
# the vents, the mines, the ammo crates, the fx objects and the volumes pt_deck and tv_deck (the
# walk to the deck is the deck phase's own).

@activity_bundle(0xEFF1B0C8)
bool bay_done = false
bool hall_done = false
bool tank_done = false
squad engine_bay_squad1
squad engine_bay_squad2
squad engine_bay_squad3
squad hall_high_squad1
squad hall_low_squad1
squad hall_low_squad2
squad sq_tank
squad_member sq_tank__tank
squad sq_tank_adds1a
squad sq_tank_adds1b
squad sq_tank_adds1c
squad sq_tank_adds2a
squad sq_tank_adds2b
squad sq_tank_adds2c
squad sq_tank_adds3a
squad sq_tank_adds3b
squad sq_tank_adds3c
squad sq_firing_line1
squad sq_firing_line2
squad sq_firing_line3
squad sq_firing_line4
squad sq_tank_sentries
squad sq_tank_backguard
squad sq_tank_frontguard
squad sq_named_gladiator
squad sq_named_centurion
trigger_volume tv_anchor_back
player_trigger pt_anchor_back bind(tv_anchor_back)

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_bay():
    sc_bay.wake()

script sc_bay():
    fight([engine_bay_squad1, engine_bay_squad2, engine_bay_squad3])
    bay_done = true

def bay_cleared():
    return bay_done

def begin_hall():
    sc_hall.wake()

script sc_hall():
    fight([hall_high_squad1, hall_low_squad1, hall_low_squad2])
    fight([sq_firing_line1, sq_firing_line2, sq_firing_line3, sq_firing_line4])
    hall_done = true

def hall_cleared():
    return hall_done

def begin_tank():
    sc_tank.wake()

# The tank's guards first; the rear guard and the named squads when the party is at the back
# (pt_anchor_back); the tank comes with its adds in three rounds.
script sc_tank():
    fight([sq_tank_sentries, sq_tank_frontguard])
    sleep_until(pt_anchor_back.is_triggered())
    fight([sq_tank_backguard, sq_named_gladiator, sq_named_centurion])
    place_group([sq_tank])
    fight([sq_tank_adds1a, sq_tank_adds1b, sq_tank_adds1c])
    fight([sq_tank_adds2a, sq_tank_adds2b, sq_tank_adds2c])
    fight([sq_tank_adds3a, sq_tank_adds3b, sq_tank_adds3c])
    wait_fall(sq_tank__tank)
    tank_done = true

def tank_dead():
    return tank_done
