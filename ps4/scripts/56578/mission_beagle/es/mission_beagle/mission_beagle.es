# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_beagle\mission_beagle.es
#
# The Walls Come Down (world mission_beagle; activities 389 and 390 and the activities that name
# the same world). The root starts nothing of its own: it declares the seven phase rows of its
# bundle (named mission_beagle: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export. There is no live capture of this world (no run of the live capture,
# Xbox 360, build 51539, exists for it): the order of its phases, objectives and slices is
# inferred from the row names (each phase's name says where it goes (highway, breach, graveyard,
# rocketyard) and each phase's objective rows name that place, and the mission's own bundles are
# served in the slice set of the same name); the way to confirm it is a lab run. Every start
# slice, objective order and squad assignment here is ours or inferred.. It is not Bungie's script
# (see the README beside the scripts). The bundle lists the phases in no order. The mission's
# dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   mission_beagle_mission1.esp  phase_highway_intro          the highway intro (the start, inferred)
#   mission_beagle_mission2.esp  phase_highway_gameplay       go to the breach
#   mission_beagle_mission3.esp  phase_goto_graveyard         through the breach to the graveyard
#   mission_beagle_mission4.esp  phase_scan_graveyard         scan the bodies
#   mission_beagle_mission5.esp  phase_goto_rocketyard        go to the rocketyard
#   mission_beagle_mission6.esp  phase_rocketyard_boss        kill the Hive
#   mission_beagle_mission7.esp  phase_siva_reveal            the sensor grid, clear out the hostiles (inferred last)
#
# The encounters are the mission's own bundles (each served in one slice set only); none has a
# name found, so each is a file named for its group id. Which phase and objective a squad belongs
# to is ours (inferred from the row names and the slice sets the bundles are served in; see the
# README). The other slice bundles are shared with the other Plaguelands worlds or public and are
# not written.

@activity_bundle("mission_beagle")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: highway is
# slice set 88, breach 16, graveyard 56 and rocketyard 112). A phase's region is the slice set its
# first objective's destination or bundle is served in (inferred). The world's table has other
# slice sets whose bundles are shared with other worlds; they are not part of the script.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_beagle")
@start_slice("highway", "phase_highway_intro")
@phase("phase_highway_intro", "highway")
@phase("phase_highway_gameplay", "highway")
@phase("phase_goto_graveyard", "breach")
@phase("phase_scan_graveyard", "graveyard")
@phase("phase_goto_rocketyard", "graveyard")
@phase("phase_rocketyard_boss", "rocketyard")
@phase("phase_siva_reveal", "rocketyard")

mission_beagle_mission1 phase_highway_intro
mission_beagle_mission2 phase_highway_gameplay
mission_beagle_mission3 phase_goto_graveyard
mission_beagle_mission4 phase_scan_graveyard
mission_beagle_mission5 phase_goto_rocketyard
mission_beagle_mission6 phase_rocketyard_boss
mission_beagle_mission7 phase_siva_reveal

@startup()
script ss_mission_beagle():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
