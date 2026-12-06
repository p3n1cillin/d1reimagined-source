# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_5_hangar\act_cosmo_m0_5_hangar.es
#
# Restoration (world act_cosmo_m0_5_hangar; activity 166 and the activities that name the same
# world). The root starts nothing of its own: it declares the three phase rows of its bundle
# (named act_cosmo_m0_5_hangar: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (cosmo_m0_5_phase02_hangar, with the one objective that
# run never serves) is inferred; the flow inside a phase is read from row names and is ours or
# inferred wherever it says so. It is not Bungie's script (see the README beside the scripts). The
# bundle lists the phases in no order. The mission's dialogue sequences, its cinematics and
# checkpoints are not written.
#
#   act_cosmo_m0_5_hangar_mission1.esp  cosmo_m0_5_phase00_delta_s     the two opening objectives (the start)
#   act_cosmo_m0_5_hangar_mission2.esp  cosmo_m0_5_phase01_hangar      go to the hangar, loot
#   act_cosmo_m0_5_hangar_mission3.esp  cosmo_m0_5_phase02_hangar      the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The slice-56 bundle
# (0xd7f68da0) is one that run shows a public instance serve (the mission's own placements and its
# ambient encounters); only the placements are written. The slice-0 and the other slice bundles
# (0xed3c5b0a and the rest) are not written.

@activity_bundle("act_cosmo_m0_5_hangar")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: delta_s is
# slice set 56 and hangar 104). One run of the live capture (Xbox 360, build 51539; label capture)
# shows the party start in slice 56 (public, the fixture's) and move 56, 104. A phase's region
# here is the slice its first objective is served in: the first phase in delta_s, the walk to the
# hangar and the last phases in hangar for the objectives served there. The capture is of one run:
# it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_cosmo_m0_5_hangar")
@start_slice("delta_s", "cosmo_m0_5_phase00_delta_s")
@phase("cosmo_m0_5_phase00_delta_s", "delta_s")
@phase("cosmo_m0_5_phase01_hangar", "hangar")
@phase("cosmo_m0_5_phase02_hangar", "hangar")

act_cosmo_m0_5_hangar_mission1 cosmo_m0_5_phase00_delta_s
act_cosmo_m0_5_hangar_mission2 cosmo_m0_5_phase01_hangar
act_cosmo_m0_5_hangar_mission3 cosmo_m0_5_phase02_hangar

@startup()
script ss_act_cosmo_m0_5_hangar():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
