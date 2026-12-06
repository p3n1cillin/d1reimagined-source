# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_hound\mission_hound.es
#
# The Plaguelands (world mission_hound; activities 391 and 392 and the activities that name the
# same world). The root starts nothing of its own: it declares the six phase rows of its bundle
# (named mission_hound: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export. There is no live capture of this world (no run of the live capture, Xbox
# 360, build 51539, exists for it): the order of its phases, objectives and slices is inferred
# from the row names (each phase's name, and its objectives' names and squads' names, say where it
# is: the rocketyard, the foundry, the bluff, the bunker and the trenches, and the mission's own
# bundles are served in one slice set each); the way to confirm it is a lab run. Every start
# slice, objective order and squad assignment here is ours or inferred.. It is not Bungie's script
# (see the README beside the scripts). The bundle lists the phases in no order. The mission's
# dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   mission_hound_mission1.esp  phase_rocketyard_intro     go to the foundry (the start)
#   mission_hound_mission2.esp  phase_foundry_arrival      enter the foundry, kill, go to the bluff
#   mission_hound_mission3.esp  phase_bluff_plaguelands    wait for the guns, go to the bunker
#   mission_hound_mission4.esp  phase_bunker_takedown      the bunker
#   mission_hound_mission5.esp  phase_trenches_infiltrate  the trenches' exterior, the AA guns
#   mission_hound_mission6.esp  phase_trenches_destroy     kill the tank (inferred last)
#
# The encounters are the mission's own bundles (each served in one slice set only); none has a
# name found, so each is a file named for its group id. Which phase and objective a squad belongs
# to is ours (inferred from the row names and the slice sets the bundles are served in; see the
# README). The other slice bundles are shared with the other Plaguelands worlds or public and are
# not written.

@activity_bundle("mission_hound")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rocketyard is
# slice set 112 and turret 160; the names of slice sets 168, 8 and 32 were not found, so a phase
# there is in the region's hash: 0x4eeec4db, 0xd14405b8 and 0x9dc7da06). A phase's region is the
# slice set the bundle of its objectives is served in (inferred). The world's table has other
# slice sets whose bundles are shared with other worlds; they are not part of the script.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_hound")
@start_slice("rocketyard", "phase_rocketyard_intro")
@phase("phase_rocketyard_intro", "rocketyard")
@phase("phase_foundry_arrival", 0x4eeec4db)
@phase("phase_bluff_plaguelands", 0xd14405b8)
@phase("phase_bunker_takedown", 0x9dc7da06)
@phase("phase_trenches_infiltrate", "turret")
@phase("phase_trenches_destroy", "turret")

mission_hound_mission1 phase_rocketyard_intro
mission_hound_mission2 phase_foundry_arrival
mission_hound_mission3 phase_bluff_plaguelands
mission_hound_mission4 phase_bunker_takedown
mission_hound_mission5 phase_trenches_infiltrate
mission_hound_mission6 phase_trenches_destroy

@startup()
script ss_mission_hound():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
