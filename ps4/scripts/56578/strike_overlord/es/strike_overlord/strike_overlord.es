# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_overlord\strike_overlord.es
#
# Shield Brothers (world strike_overlord; activity 74 and the weekly and nightfall strike
# activities that name the same world). The root starts nothing of its own: it declares the 7
# phase rows of its bundle (named strike_overlord: the FNV-1 of that name is the bundle's group
# id) in the order they are played, and each phase is the mission file beside it. Authored for
# this project from the row names of the content export; it is not Bungie's script and there is
# no live capture of this strike (see the README beside the scripts). The bundle lists the
# phases in no order and their names carry no numbers: the order below is read from the phase
# rows' own names and from the names of the objectives and triggers the encounter bundles hold
# (README, "Phase order"), and is labelled inferred.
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
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes).
# block is slice set 0 (the activity table's start), hold 96, deck 88 and crux 80. The first
# phase plays in the start slice, each later one in the slice set of the place it works in.
# Open: whether the first phase should play in the start slice, as here, is not known.
@activity("strike_overlord")
@start_slice("block", "overlord_hold_goto_phase")
@phase("overlord_hold_goto_phase", "block")
@phase("overlord_hold_door_phase", "hold")
@phase("overlord_hold_tank_phase", "hold")
@phase("overlord_deck_goto_phase", "deck")
@phase("overlord_crux_goto_phase", "crux")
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
