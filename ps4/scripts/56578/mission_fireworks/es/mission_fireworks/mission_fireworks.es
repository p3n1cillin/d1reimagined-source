# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_fireworks\mission_fireworks.es
#
# Beauty in Delivery (world mission_fireworks; activity 460). The root starts nothing of its own:
# it declares the three phase rows of its bundle (named mission_fireworks: the FNV-1 of that name
# is the bundle's group id) in the order they are played, and each phase is the mission file
# beside it. Authored for this project from the rows of the content export. There is no live
# capture of this world (no run of the live capture, Xbox 360, build 51539, exists for it): the
# order of its phases, objectives and slices is inferred from the row names (the phases are
# approach, defend and finale, and the objectives are approach, locate, defend, gjallarhorn and
# finale); the way to confirm it is a lab run. Every start slice, objective order and squad
# assignment here is ours or inferred.. It is not Bungie's script (see the README beside the
# scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences
# and checkpoints are not written.
#
#   mission_fireworks_mission1.esp  phase_approach approach the hill (the start)
#   mission_fireworks_mission2.esp  phase_defend   locate the hill, defend it
#   mission_fireworks_mission3.esp  phase_finale   Gjallarhorn, the finale, the end (inferred last)
#
# The encounter is the mission's own bundle (0x5a332d63, served in the world's one slice set); no
# name was found for it, so it is a file named for its group id. Which phase and objective a squad
# belongs to is ours (inferred from the row names; see the README).

@activity_bundle("mission_fireworks")
# The world has one slice set (0) and so one region, pvp_cosmobattle (the FNV-1 of that name
# equals the region hash). Every phase is in it.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_fireworks")
@start_slice("pvp_cosmobattle", "phase_approach")
@phase("phase_approach", "pvp_cosmobattle")
@phase("phase_defend", "pvp_cosmobattle")
@phase("phase_finale", "pvp_cosmobattle")

mission_fireworks_mission1 phase_approach
mission_fireworks_mission2 phase_defend
mission_fireworks_mission3 phase_finale

@startup()
script ss_mission_fireworks():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
