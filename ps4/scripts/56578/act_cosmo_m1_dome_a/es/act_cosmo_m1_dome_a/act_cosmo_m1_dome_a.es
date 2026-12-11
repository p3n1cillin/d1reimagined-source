# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m1_dome_a\act_cosmo_m1_dome_a.es
#
# The Dark Within (world act_cosmo_m1_dome_a; activity 168 and the activities that name the same
# world). The root starts nothing of its own: it declares the three phase rows of its bundle
# (named act_cosmo_m1_dome_a: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (cosmo_m1_phase_end) is inferred; the flow inside a phase
# is read from row names and is ours or inferred wherever it says so. It is not Bungie's script
# (see the README beside the scripts). The bundle lists the phases in no order. The mission's
# Ghost lines the reference starts when the party is ready or from its mission file are written
# (the sequence bundle); its music cues, the lines it starts from point triggers, its cinematics
# and checkpoints are not.
#
#   act_cosmo_m1_dome_a_mission1.esp  cosmo_m1_phase00_dome_a      the dome, the basement (the start)
#   act_cosmo_m1_dome_a_mission2.esp  cosmo_m1_phase01_dome_a      the upper dome
#   act_cosmo_m1_dome_a_mission3.esp  cosmo_m1_phase_end           the end (inferred last)
#
# The encounters are the mission's own bundles. One has a name (the FNV-1 of the file name is the
# bundle's group id; the name was recovered by hashing candidates against the export's group ids,
# see the README); the two road bundles have none and are files named for their group id. The
# sequence bundle (0x8bd80dbe, no name found) is written: the Ghost's lines and the music intro
# the reference starts when the party is ready.

@activity_bundle("act_cosmo_m1_dome_a")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: delta_n is
# slice set 48, delta_s 56, dome_a 64). One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 56 (the activity table's start; its private start, 8, is
# never seen in that run) and move 56, 48, 64. The first phase plays in the start slice, the later
# ones in dome_a (64), the slice their names carry; the first objective is announced in 56 and
# again on entering 64. The capture is of one run: it gives the order and the slices, not timings,
# and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_cosmo_m1_dome_a")
@start_slice("delta_s", "cosmo_m1_phase00_dome_a")
@phase("cosmo_m1_phase00_dome_a", "delta_s")
@phase("cosmo_m1_phase01_dome_a", "dome_a")
@phase("cosmo_m1_phase_end", "dome_a")

act_cosmo_m1_dome_a_mission1 cosmo_m1_phase00_dome_a
act_cosmo_m1_dome_a_mission2 cosmo_m1_phase01_dome_a
act_cosmo_m1_dome_a_mission3 cosmo_m1_phase_end

@startup()
script ss_act_cosmo_m1_dome_a():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
