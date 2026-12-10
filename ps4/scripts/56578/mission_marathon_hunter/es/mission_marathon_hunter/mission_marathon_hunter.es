# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_hunter\mission_marathon_hunter.es
#
# A Ranger Found (world mission_marathon_hunter; activity 247). The root starts nothing of its
# own: it declares the four phase rows of its bundle (named mission_marathon_hunter: the FNV-1 of
# that name is the bundle's group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the rows of the content export. There is no live
# capture of this world (no run of the live capture, Xbox 360, build 51539, exists for it): the
# order of its phases, objectives and slices is inferred from the row names (the phase rows are
# longshot_goto (the interaction with Tevis), longshot_cinematic (the bow), longshot_kill and
# longshot_end, and the export lists them in that order); the way to confirm it is a lab run.
# Every start slice, objective order and squad assignment here is ours or inferred.. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences and checkpoints are not written.
#
#   mission_marathon_hunter_mission1.esp  phase_longshot_goto            push through to Tevis, the interaction (the start)
#   mission_marathon_hunter_mission2.esp  phase_longshot_cinematic       the bow (cinematic)
#   mission_marathon_hunter_mission3.esp  phase_longshot_kill            kill the Vex
#   mission_marathon_hunter_mission4.esp  phase_longshot_end             the end (inferred last)
#
# The encounters are the mission's own bundles (both served in slice set 0; slice set 1 serves the
# phase bundle, a dialogue bundle and the world's group); no name was found for either, so each is
# a file named for its group id. Which phase and objective a squad belongs to is ours (inferred
# from the row names; see the README). The mission's dialogue bundle (0xf6c84b0c) is not written.

@activity_bundle("mission_marathon_hunter")
# The world's two slice sets, 0 and 1, share one region, pvp_longshot (the FNV-1 of that name
# equals the region hash). Slice set 0 also serves the two encounter bundles; slice set 1 serves
# the phase bundle, a dialogue bundle and the world's group only. Every phase is in the one region
# (the world table's start, slice set 0, is not changed here, see the README).
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_marathon_hunter")
@start_slice("pvp_longshot", "phase_longshot_goto")
@phase("phase_longshot_goto", "pvp_longshot")
@phase("phase_longshot_cinematic", "pvp_longshot")
@phase("phase_longshot_kill", "pvp_longshot")
@phase("phase_longshot_end", "pvp_longshot")

mission_marathon_hunter_mission1 phase_longshot_goto
mission_marathon_hunter_mission2 phase_longshot_cinematic
mission_marathon_hunter_mission3 phase_longshot_kill
mission_marathon_hunter_mission4 phase_longshot_end

@startup()
script ss_mission_marathon_hunter():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
