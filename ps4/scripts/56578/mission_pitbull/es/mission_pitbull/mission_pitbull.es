# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pitbull\mission_pitbull.es
#
# Download Complete (world mission_pitbull; activities 393 and 394 and the activities that name
# the same world). The root starts nothing of its own: it declares the six phase rows of its
# bundle (0xaf720cf5, no name found for it) in the order they are played, and each phase is the
# mission file beside it. Authored for this project from the rows of the content export. There is
# no live capture of this world (no run of the live capture, Xbox 360, build 51539, exists for
# it): the order of its phases, objectives and slices is inferred from the row names (each phase's
# name says where it is and what it asks (the penthouse: go there, interact; the atrium: open the
# door, get the data, defend it; then the end), and the mission's own bundles are served in one
# slice set each); the way to confirm it is a lab run. Every start slice, objective order and
# squad assignment here is ours or inferred.. It is not Bungie's script (see the README beside the
# scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences
# and checkpoints are not written.
#
#   mission_pitbull_mission1.esp  pitbull_penthouse_goto_phase       go to the penthouse (the start)
#   mission_pitbull_mission2.esp  pitbull_penthouse_interact_phase   the interactable, the terminal
#   mission_pitbull_mission3.esp  pitbull_atrium_open_door_phase     open the door, drop down
#   mission_pitbull_mission4.esp  pitbull_atrium_get_data_phase      clear the atrium
#   mission_pitbull_mission5.esp  pitbull_atrium_defend_phase        get the data, clear again
#   mission_pitbull_mission6.esp  pitbull_end_phase                  the end (inferred last)
#
# The encounters are the mission's own bundles (each served in one slice set only); none has a
# name found, so each is a file named for its group id. Which phase and objective a squad belongs
# to is ours (inferred from the row names and the slice sets the bundles are served in; see the
# README). The other slice bundles are shared with other worlds or public and are not written. The
# bundle of the mission's dialogue and music sequences (0x3c1908b9) is not written.

@activity_bundle(0xaf720cf5)
# The regions are the slice sets' own (FNV-1 of the name equals the region hash: penthouse is
# slice set 136; the names of slice sets 40 and 0 were not found, so a phase there is in the
# region's hash: 0x1fe2db2a and 0x92a9921f). The first phase starts at the courtyard (slice 40)
# because its objective walks to the penthouse and the courtyard bundle is the mission's only
# other bundle before it (inferred); the atrium phases are in slice 0, where the atrium bundle is
# served. The world's table has other slice sets whose bundles are public or shared with other
# worlds; they are not part of the script.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_pitbull")
@start_slice(0x1fe2db2a, "pitbull_penthouse_goto_phase")
@phase("pitbull_penthouse_goto_phase", 0x1fe2db2a)
@phase("pitbull_penthouse_interact_phase", "penthouse")
@phase("pitbull_atrium_open_door_phase", 0x92a9921f)
@phase("pitbull_atrium_get_data_phase", 0x92a9921f)
@phase("pitbull_atrium_defend_phase", 0x92a9921f)
@phase("pitbull_end_phase", 0x92a9921f)

mission_pitbull_mission1 pitbull_penthouse_goto_phase
mission_pitbull_mission2 pitbull_penthouse_interact_phase
mission_pitbull_mission3 pitbull_atrium_open_door_phase
mission_pitbull_mission4 pitbull_atrium_get_data_phase
mission_pitbull_mission5 pitbull_atrium_defend_phase
mission_pitbull_mission6 pitbull_end_phase

@startup()
script ss_mission_pitbull():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
