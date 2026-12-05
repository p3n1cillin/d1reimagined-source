# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m07_northern_tides\act_venus_m07_northern_tides.es
#
# Eye of a Gate Lord (world act_venus_m07_northern_tides; activity 193 and the activities that
# name the same world). The root starts nothing of its own: it declares the five phase rows of its
# bundle (named act_venus_m07_northern_tides: the FNV-1 of that name is the bundle's group id) in
# the order they are played, and each phase is the mission file beside it. Authored for this
# project from the rows of the content export; the start slice, the objective order and the slice
# sequence come from one run of the live capture (Xbox 360, build 51539) of this same world
# (provenance label capture); the place of the last phase (phase_northern_tides_outro) is
# inferred; the flow inside a phase is read from row names and is ours or inferred wherever it
# says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the
# phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints
# are not written.
#
#   act_venus_m07_northern_tides_mission1.esp  phase_complex_scan_node            scan the Vex node (the start)
#   act_venus_m07_northern_tides_mission2.esp  phase_southern_tides_goto          goto the Northern Tides
#   act_venus_m07_northern_tides_mission3.esp  phase_northern_tides_ascend_steps  ascend the steps
#   act_venus_m07_northern_tides_mission4.esp  phase_northern_tides_boss          summon and kill the Gatekeeper
#   act_venus_m07_northern_tides_mission5.esp  phase_northern_tides_outro         the end (inferred last)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_venus_m07_northern_tides")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: complex is
# slice set 32, southern_tides 168 and northern_tides 104; slice set 24, the start, has no name
# found and is written by its region hash). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 24 and move 24, 72, 32, 224, 168, 104. A phase's
# region here is the slice its first objective is served in in that run. The capture is of one
# run: it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_venus_m07_northern_tides")
@start_slice(0x8E80D8BE, "phase_complex_scan_node")
@phase("phase_complex_scan_node", 0x8E80D8BE)
@phase("phase_southern_tides_goto", "complex")
@phase("phase_northern_tides_ascend_steps", "southern_tides")
@phase("phase_northern_tides_boss", "northern_tides")
@phase("phase_northern_tides_outro", "northern_tides")

act_venus_m07_northern_tides_mission1 phase_complex_scan_node
act_venus_m07_northern_tides_mission2 phase_southern_tides_goto
act_venus_m07_northern_tides_mission3 phase_northern_tides_ascend_steps
act_venus_m07_northern_tides_mission4 phase_northern_tides_boss
act_venus_m07_northern_tides_mission5 phase_northern_tides_outro

@startup()
script ss_act_venus_m07_northern_tides():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
