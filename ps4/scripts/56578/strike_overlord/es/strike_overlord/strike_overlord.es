# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_overlord\strike_overlord.es
#
# Shield Brothers (world strike_overlord; activity 74 and the weekly and nightfall strike
# activities that name the same world). The root starts nothing of its own: it declares the 7
# phase rows of its bundle (named strike_overlord: the FNV-1 of that name is the bundle's group
# id) in the order they are played, and each phase is the mission file beside it. Authored for
# this project from the row names of the content export; it is not Bungie's script (see the
# README beside the scripts). The bundle lists the phases in no order and their names carry no
# numbers: the order, the start slice and the slice of each phase come from the live capture
# (Xbox 360, build 51539) of this same world (label capture; README, "Phase order"), read for
# the objectives it shows going active and the slices the party moves through; the flow inside a
# phase is read from row names and is ours.
#
#   strike_overlord_mission1.esp  overlord_hold_goto_phase       to the hold, the engine bay
#   strike_overlord_mission2.esp  overlord_hold_door_phase       the door of the hold, the hall
#   strike_overlord_mission3.esp  overlord_hold_tank_phase       the tank
#   strike_overlord_mission4.esp  overlord_deck_goto_phase       to the deck, the performance and the battle
#   strike_overlord_mission5.esp  overlord_crux_goto_phase       to the crux
#   strike_overlord_mission6.esp  overlord_crux_boss_phase       the boss interaction and the two bosses, the turrets
#   strike_overlord_mission7.esp  overlord_crux_post_boss_phase  the end of the strike
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("strike_overlord")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes; a public slice set whose name was not found is written as its region hash).
# The order, the start and the slices are capture (Xbox 360, build 51539, this same world; one
# run): the party starts in the public slice set 152 (name not found, so its region hash is
# written; slice set 0, block, is never visited) and moves 152, 96 (hold), 88 (deck), 80 (crux).
# A goto objective is active in the slice before its destination and is done by a trigger volume
# in the destination, so the hold goto plays in 152 (done on entering 96), the deck goto in 96
# and the crux goto in 88 (done in 80); the other phases play in the slice their names carry.
@activity("strike_overlord")
@start_slice(0x7DB16DB9, "overlord_hold_goto_phase")
@phase("overlord_hold_goto_phase", 0x7DB16DB9)
@phase("overlord_hold_door_phase", "hold")
@phase("overlord_hold_tank_phase", "hold")
@phase("overlord_deck_goto_phase", "hold")
@phase("overlord_crux_goto_phase", "deck")
@phase("overlord_crux_boss_phase", "crux")
@phase("overlord_crux_post_boss_phase", "crux")

strike_overlord_mission1 overlord_hold_goto_phase
strike_overlord_mission2 overlord_hold_door_phase
strike_overlord_mission3 overlord_hold_tank_phase
strike_overlord_mission4 overlord_deck_goto_phase
strike_overlord_mission5 overlord_crux_goto_phase
strike_overlord_mission6 overlord_crux_boss_phase
strike_overlord_mission7 overlord_crux_post_boss_phase

@startup()
script ss_strike_overlord():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
