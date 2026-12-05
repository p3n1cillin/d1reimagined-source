# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m7_selection\act_moon_m7_selection.es
#
# The Wakening (world act_moon_m7_selection; activity 211 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows it plays of the
# bundle's six (named act_moon_m7_selection: the FNV-1 of that name is the bundle's group id) in
# the order they are played, and each phase is the mission file beside it. The sixth,
# moon_m7_phase_accelerator, is not declared: the live capture (Xbox 360, build 51539) never shows
# it and nothing places it, so it is unreached (open). Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of that capture of this same world (provenance label capture); the place of the last phase
# (moon_m7_phase_selection_final) is inferred; the flow inside a phase is read from row names and
# is ours or inferred wherever it says so. It is not Bungie's script (see the README beside the
# scripts). The bundle lists the phases in no order. The mission's dialogue and music sequences,
# its cinematics and checkpoints are not written.
#
#   act_moon_m7_selection_mission1.esp  moon_m7_phase_launchtubes        goto the launch tubes (the start)
#   act_moon_m7_selection_mission2.esp  moon_m7_phase_selection          goto the selection (through Strength)
#   act_moon_m7_selection_mission3.esp  moon_m7_phase_selection_hall     goto the hall, the twist
#   act_moon_m7_selection_mission4.esp  moon_m7_phase_selection_boss     kill the boss (Crota)
#   act_moon_m7_selection_mission5.esp  moon_m7_phase_selection_final    the end (inferred)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README).

@activity_bundle("act_moon_m7_selection")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is
# slice set 8, launchtubes 24, moonbase 48, selection 80, strength 88). One run of the live
# capture (Xbox 360, build 51539; label capture) shows the party start in slice 8 and move 8, 48,
# 24, 88, 80. The first phase plays in the start slice (its goto is active in 8 and done after the
# party enters 24); the selection phases play in selection (80), the slice their names carry (the
# selection goto is active in 24 and then 88, the hall goto and the boss in 80). The capture is of
# one run: it gives the order and the slices, not timings, and no timing is taken from it.
@activity("act_moon_m7_selection")
@start_slice("accelerator", "moon_m7_phase_launchtubes")
@phase("moon_m7_phase_launchtubes", "accelerator")
@phase("moon_m7_phase_selection", "selection")
@phase("moon_m7_phase_selection_hall", "selection")
@phase("moon_m7_phase_selection_boss", "selection")
@phase("moon_m7_phase_selection_final", "selection")

act_moon_m7_selection_mission1 moon_m7_phase_launchtubes
act_moon_m7_selection_mission2 moon_m7_phase_selection
act_moon_m7_selection_mission3 moon_m7_phase_selection_hall
act_moon_m7_selection_mission4 moon_m7_phase_selection_boss
act_moon_m7_selection_mission5 moon_m7_phase_selection_final

@startup()
script ss_act_moon_m7_selection():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
