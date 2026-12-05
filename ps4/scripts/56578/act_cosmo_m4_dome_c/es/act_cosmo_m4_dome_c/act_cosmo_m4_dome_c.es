# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m4_dome_c\act_cosmo_m4_dome_c.es
#
# The Last Array (world act_cosmo_m4_dome_c; activity 172 and the activities that name the same
# world). The root starts nothing of its own: it declares the four phase rows of its bundle (named
# act_cosmo_m4_dome_c: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the flow inside a phase is read from row names and is ours or inferred wherever it says so. The
# third phase's second objective (obj_m4_o3b) is never seen in that run and is not scripted as
# reached (open). It is not Bungie's script (see the README beside the scripts). The bundle lists
# the phases in no order. The mission's dialogue and music sequences, its cinematics and
# checkpoints are not written.
#
#   act_cosmo_m4_dome_c_mission1.esp  cosmo_m4_phase00_array       the array, the dome's upper level
#   act_cosmo_m4_dome_c_mission2.esp  cosmo_m4_phase01_dome_c      the corridors, the control room
#   act_cosmo_m4_dome_c_mission3.esp  cosmo_m4_phase02_dome_c      the terminal, the assault
#   act_cosmo_m4_dome_c_mission4.esp  cosmo_m4_phase_end           the finish (inferred last)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). The sequence bundle (0xf9e600a7) is not
# written.

@activity_bundle("act_cosmo_m4_dome_c")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: array is slice
# set 0, delta_n 48, dome_a 64, dome_c 72). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 48 (the activity table's start) and move 48, 64,
# 72. The first phase plays in the start slice (its first objective is active in 48, its second in
# the slices after it); the later phases play in dome_c (72), the slice their names carry, the
# second phase's objective being announced again on entering 72. The phase name's own region,
# array (slice set 0), is never seen in that run. The capture is of one run: it gives the order
# and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_cosmo_m4_dome_c")
@start_slice("delta_n", "cosmo_m4_phase00_array")
@phase("cosmo_m4_phase00_array", "delta_n")
@phase("cosmo_m4_phase01_dome_c", "dome_c")
@phase("cosmo_m4_phase02_dome_c", "dome_c")
@phase("cosmo_m4_phase_end", "dome_c")

act_cosmo_m4_dome_c_mission1 cosmo_m4_phase00_array
act_cosmo_m4_dome_c_mission2 cosmo_m4_phase01_dome_c
act_cosmo_m4_dome_c_mission3 cosmo_m4_phase02_dome_c
act_cosmo_m4_dome_c_mission4 cosmo_m4_phase_end

@startup()
script ss_act_cosmo_m4_dome_c():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
