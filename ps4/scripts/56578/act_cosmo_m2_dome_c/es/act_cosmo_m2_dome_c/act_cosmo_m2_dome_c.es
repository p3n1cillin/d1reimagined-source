# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m2_dome_c\act_cosmo_m2_dome_c.es
#
# The Warmind (world act_cosmo_m2_dome_c; activity 170 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# act_cosmo_m2_dome_c: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# every phase row carries an objective in that run's order, and the last one
# (cosmo_m2_phase04_dome_c) ends the mission by our choice; the flow inside a phase is read from
# row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README
# beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics and checkpoints are not written.
#
#   act_cosmo_m2_dome_c_mission1.esp  cosmo_m2_phase00_delta_n     delta north (the start)
#   act_cosmo_m2_dome_c_mission2.esp  cosmo_m2_phase01_dry_sea     the dry sea, the antennas
#   act_cosmo_m2_dome_c_mission3.esp  cosmo_m2_phase02_dome_c      the pipe room, the guards
#   act_cosmo_m2_dome_c_mission4.esp  cosmo_m2_phase03_dome_c      the first waves
#   act_cosmo_m2_dome_c_mission5.esp  cosmo_m2_phase04_dome_c      the placement, the end
#
# The encounters are the mission's own bundles. One has a name (the FNV-1 of the file name is the
# bundle's group id; the name was recovered by hashing candidates against the export's group ids,
# see the README); the road and dry sea bundles have none and are files named for their group id.
# The sequence bundle (0x82945a01) is not written.

@activity_bundle("act_cosmo_m2_dome_c")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: delta_n is
# slice set 48, delta_s 56, dome_c 72, dry_sea 88). One run of the live capture (Xbox 360, build
# 51539; label capture) shows the party start in slice 56 (the activity table's start) and move
# 56, 48, 88, 72. The first phase plays in the start slice, the dry sea phase in dry_sea (88) and
# the later three in dome_c (72), the slices their names carry; the second phase's two objectives
# are active in 48 and then 88, and the third objective is announced again after 72 is entered.
# The capture is of one run: it gives the order and the slices, not timings, and no timing is
# taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_cosmo_m2_dome_c")
@start_slice("delta_s", "cosmo_m2_phase00_delta_n")
@phase("cosmo_m2_phase00_delta_n", "delta_s")
@phase("cosmo_m2_phase01_dry_sea", "dry_sea")
@phase("cosmo_m2_phase02_dome_c", "dome_c")
@phase("cosmo_m2_phase03_dome_c", "dome_c")
@phase("cosmo_m2_phase04_dome_c", "dome_c")

act_cosmo_m2_dome_c_mission1 cosmo_m2_phase00_delta_n
act_cosmo_m2_dome_c_mission2 cosmo_m2_phase01_dry_sea
act_cosmo_m2_dome_c_mission3 cosmo_m2_phase02_dome_c
act_cosmo_m2_dome_c_mission4 cosmo_m2_phase03_dome_c
act_cosmo_m2_dome_c_mission5 cosmo_m2_phase04_dome_c

@startup()
script ss_act_cosmo_m2_dome_c():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
