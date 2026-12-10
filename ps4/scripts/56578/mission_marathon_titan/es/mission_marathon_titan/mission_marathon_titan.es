# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_titan\mission_marathon_titan.es
#
# Bound by Fire (world mission_marathon_titan; activity 248). The root starts nothing of its own:
# it declares the five phase rows of its bundle (0xd21c7894; no name was found for it, so the
# bundle is named by its group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the rows of the content export. There is no live
# capture of this world (no run of the live capture, Xbox 360, build 51539, exists for it): the
# order of its phases, objectives and slices is inferred from the row names (the phase rows are
# solarforge_goto (go to the forge), solarforge_activate (the two lasers), solarforge_cinematic,
# solarforge_kill and solarforge_end; the order of the first two is ours, as the export lists the
# lasers' phase first); the way to confirm it is a lab run. Every start slice, objective order and
# squad assignment here is ours or inferred.. It is not Bungie's script (see the README beside the
# scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences
# and checkpoints are not written.
#
#   mission_marathon_titan_mission1.esp  phase_solarforge_goto          go to the forge (the start)
#   mission_marathon_titan_mission2.esp  phase_solarforge_activate      activate the laser, focus the laser
#   mission_marathon_titan_mission3.esp  phase_solarforge_cinematic     the forge is lit (cinematic)
#   mission_marathon_titan_mission4.esp  phase_solarforge_kill          kill the Vex
#   mission_marathon_titan_mission5.esp  phase_solarforge_end           the end (inferred last)
#
# The encounter is the mission's own bundle (0x9bbee020, served in slice set 0; slice set 1 serves
# the phase bundle, a dialogue bundle and the world's group only); no name was found for it, so it
# is a file named for its group id. Which phase and objective a squad belongs to is ours (inferred
# from the row names; see the README). The mission's dialogue bundle (0xc17d6719) is not written.

@activity_bundle(0xd21c7894)
# The world's two slice sets, 0 and 1, share one region hash (0xEF476688; no name was found for
# it, so the script writes the hash). Slice set 0 also serves the encounter bundle; slice set 1
# serves the phase bundle, a dialogue bundle and the world's group only. Every phase is in the one
# region (the world table's start, slice set 0, is not changed here, see the README).
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_marathon_titan")
@start_slice(0xEF476688, "phase_solarforge_goto")
@phase("phase_solarforge_goto", 0xEF476688)
@phase("phase_solarforge_activate", 0xEF476688)
@phase("phase_solarforge_cinematic", 0xEF476688)
@phase("phase_solarforge_kill", 0xEF476688)
@phase("phase_solarforge_end", 0xEF476688)

mission_marathon_titan_mission1 phase_solarforge_goto
mission_marathon_titan_mission2 phase_solarforge_activate
mission_marathon_titan_mission3 phase_solarforge_cinematic
mission_marathon_titan_mission4 phase_solarforge_kill
mission_marathon_titan_mission5 phase_solarforge_end

@startup()
script ss_mission_marathon_titan():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
