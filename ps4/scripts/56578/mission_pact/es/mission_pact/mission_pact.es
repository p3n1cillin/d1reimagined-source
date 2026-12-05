# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pact\mission_pact.es
#
# The Ruling House (world mission_pact; activity 216 and the activities that name the same world).
# The root starts nothing of its own: it declares the five phase rows of its bundle (named
# mission_pact: the FNV-1 of that name is the bundle's group id) in the order they are played, and
# each phase is the mission file beside it. Authored for this project from the rows of the content
# export; the start slice, the objective order and the slice sequence come from one run of the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of
# the last phase (phase_command_end) is inferred; the flow inside a phase is read from row names
# and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside
# the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics and checkpoints are not written.
#
#   mission_pact_mission1.esp  phase_hive_shore         the shore, the cave (the start)
#   mission_pact_mission2.esp  phase_refinery           the refinery
#   mission_pact_mission3.esp  phase_command            the way to the command centre
#   mission_pact_mission4.esp  phase_command_boss       kill the three captains
#   mission_pact_mission5.esp  phase_command_end        the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The dialogue and cue
# sequences of the phase bundle are not written.

@activity_bundle("mission_pact")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: command is
# slice set 32, hive_shore 120 and refinery 152). One run of the live capture (Xbox 360, build
# 51539; label capture) shows the party start in slice 120 and move 120, 152, 160 (a transit slice
# whose content comes from a public host, not written) and 32. A phase's region here is the slice
# its first objective is served in: the shore in 120, the refinery and the first command objective
# in 152, and the boss in 32. The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_pact")
@start_slice("hive_shore", "phase_hive_shore")
@phase("phase_hive_shore", "hive_shore")
@phase("phase_refinery", "refinery")
@phase("phase_command", "refinery")
@phase("phase_command_boss", "command")
@phase("phase_command_end", "command")

mission_pact_mission1 phase_hive_shore
mission_pact_mission2 phase_refinery
mission_pact_mission3 phase_command
mission_pact_mission4 phase_command_boss
mission_pact_mission5 phase_command_end

@startup()
script ss_mission_pact():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
