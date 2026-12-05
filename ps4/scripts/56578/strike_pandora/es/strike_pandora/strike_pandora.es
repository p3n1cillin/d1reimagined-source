# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_pandora\strike_pandora.es
#
# The Sunless Cell (world strike_pandora; activity 73 and the weekly and nightfall strike
# activities that name the same world). The root starts nothing of its own: it declares the 8
# phase rows of its bundle (named strike_pandora: the FNV-1 of that name is the bundle's group
# id) in the order they are played, and each phase is the mission file beside it. Authored for
# this project from the row names of the content export; it is not Bungie's script (see the
# README beside the scripts). The bundle lists the phases in no order and their names carry no
# numbers: the order, the start slice and the slice of each phase come from the live capture
# (Xbox 360, build 51539) of this same world (label capture; README, "Phase order"), read for
# the objectives it shows going active and the slices the party moves through; the flow inside a
# phase is read from row names and is ours.
#
#   strike_pandora_mission1.esp  pandora_block_goto_phase          to the block, the Hive at the start
#   strike_pandora_mission2.esp  pandora_tower_goto_phase          to the tower
#   strike_pandora_mission3.esp  pandora_tower_open_cell_phase     the two-part interaction, the door, the clean-up
#   strike_pandora_mission4.esp  pandora_tower_defeat_taken_phase  the tower's Hive, the objective's "defeat" part
#   strike_pandora_mission5.esp  pandora_cell_goto_phase           to the cell
#   strike_pandora_mission6.esp  pandora_cell_intro_phase          the guards and the bridge
#   strike_pandora_mission7.esp  pandora_cell_boss_phase           the pit and the boss
#   strike_pandora_mission8.esp  pandora_cell_post_boss_phase      the end of the strike
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("strike_pandora")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes; a public slice set whose name was not found is written as its region hash).
# Order, start and slices are capture (Xbox 360, build 51539, this same world; one run): the
# party starts in the public slice set 152 (name not found, so its region hash is written) and
# moves 152, 0 (block), 136 (tower), 24 (cell). The tower's open-the-cell phase comes before its
# defeat-the-Taken phase (earlier versions of this folder had them the other way round, from row
# names). A goto objective is active in the slice before its destination and is done by a
# trigger volume in the destination, so the three goto phases play in 152, 0 and 136; the other
# phases play in the slice their names carry.
@activity("strike_pandora")
@start_slice(0x7DB16DB9, "pandora_block_goto_phase")
@phase("pandora_block_goto_phase", 0x7DB16DB9)
@phase("pandora_tower_goto_phase", "block")
@phase("pandora_tower_open_cell_phase", "tower")
@phase("pandora_tower_defeat_taken_phase", "tower")
@phase("pandora_cell_goto_phase", "tower")
@phase("pandora_cell_intro_phase", "cell")
@phase("pandora_cell_boss_phase", "cell")
@phase("pandora_cell_post_boss_phase", "cell")

strike_pandora_mission1 pandora_block_goto_phase
strike_pandora_mission2 pandora_tower_goto_phase
strike_pandora_mission3 pandora_tower_open_cell_phase
strike_pandora_mission4 pandora_tower_defeat_taken_phase
strike_pandora_mission5 pandora_cell_goto_phase
strike_pandora_mission6 pandora_cell_intro_phase
strike_pandora_mission7 pandora_cell_boss_phase
strike_pandora_mission8 pandora_cell_post_boss_phase

@startup()
script ss_strike_pandora():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
