# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_mutt\mission_mutt.es
#
# The Iron Tomb (world mission_mutt; activities 395 and 396 and the activities that name the same
# world). The root starts nothing of its own: it declares the nine phase rows of its bundle (named
# mission_mutt: the FNV-1 of that name is the bundle's group id) in the order they are played, and
# each phase is the mission file beside it. Authored for this project from the rows of the content
# export. There is no live capture of this world (no run of the live capture, Xbox 360, build
# 51539, exists for it): the order of its phases, objectives and slices is inferred from the row
# names (each phase's name says where it is and what it asks (the tanker, the fortress, then the
# tomb: find the elevator, enter the elevator, enter the chamber, the boss, the escape, the end),
# and the mission's own bundles are served in one slice set each); the way to confirm it is a lab
# run. Every start slice, objective order and squad assignment here is ours or inferred.. It is
# not Bungie's script (see the README beside the scripts). The bundle lists the phases in no
# order. The mission's dialogue and music sequences and checkpoints are not written.
#
#   mission_mutt_mission1.esp  mission_mutt_tanker_goto_phase           go to the tanker (the start)
#   mission_mutt_mission2.esp  mission_mutt_tanker_interact_phase       destroy the tanker
#   mission_mutt_mission3.esp  mission_mutt_fortress_goto_phase         go to the fortress, through the thunderdome
#   mission_mutt_mission4.esp  mission_mutt_tomb_find_elevator_phase    find the elevator
#   mission_mutt_mission5.esp  mission_mutt_tomb_enter_elevator_phase   enter the elevator
#   mission_mutt_mission6.esp  mission_mutt_tomb_enter_chamber_phase    enter the chamber, find the button
#   mission_mutt_mission7.esp  mission_mutt_tomb_boss_phase             the button, the axe, the Iron Lords
#   mission_mutt_mission8.esp  mission_mutt_tomb_escape_phase           start the destruct, escape
#   mission_mutt_mission9.esp  mission_mutt_tomb_end_phase              the end (inferred last)
#
# The encounters are the mission's own bundles (each served in one slice set only); none has a
# name found, so each is a file named for its group id. Which phase and objective a squad belongs
# to is ours (inferred from the row names and the slice sets the bundles are served in; see the
# README). The other slice bundles are shared with the other Plaguelands worlds or public and are
# not written.

@activity_bundle("mission_mutt")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: fortress is
# slice set 48 and tomb 152; the names of slice sets 40 and 136 were not found, so a phase there
# is in the region's hash: 0x93f6c89d and 0xb1ccc4a0). A phase's region is the slice set the
# bundle of its objectives is served in (inferred). The world's table has other slice sets whose
# bundles are shared with other worlds; they are not part of the script.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_mutt")
@start_slice(0x93f6c89d, "mission_mutt_tanker_goto_phase")
@phase("mission_mutt_tanker_goto_phase", 0x93f6c89d)
@phase("mission_mutt_tanker_interact_phase", 0xb1ccc4a0)
@phase("mission_mutt_fortress_goto_phase", "fortress")
@phase("mission_mutt_tomb_find_elevator_phase", "tomb")
@phase("mission_mutt_tomb_enter_elevator_phase", "tomb")
@phase("mission_mutt_tomb_enter_chamber_phase", "tomb")
@phase("mission_mutt_tomb_boss_phase", "tomb")
@phase("mission_mutt_tomb_escape_phase", "tomb")
@phase("mission_mutt_tomb_end_phase", "tomb")

mission_mutt_mission1 mission_mutt_tanker_goto_phase
mission_mutt_mission2 mission_mutt_tanker_interact_phase
mission_mutt_mission3 mission_mutt_fortress_goto_phase
mission_mutt_mission4 mission_mutt_tomb_find_elevator_phase
mission_mutt_mission5 mission_mutt_tomb_enter_elevator_phase
mission_mutt_mission6 mission_mutt_tomb_enter_chamber_phase
mission_mutt_mission7 mission_mutt_tomb_boss_phase
mission_mutt_mission8 mission_mutt_tomb_escape_phase
mission_mutt_mission9 mission_mutt_tomb_end_phase

@startup()
script ss_mission_mutt():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
