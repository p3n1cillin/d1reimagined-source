# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m6_rasputin\act_cosmo_m6_rasputin.es
#
# Siege of the Warmind (world act_cosmo_m6_rasputin; activity 209 and the activities that name the
# same world). The root starts nothing of its own: it declares the four phase rows of its bundle
# (named act_cosmo_m6_rasputin: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (phase_rasputin_final) is inferred; the flow inside a
# phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   act_cosmo_m6_rasputin_mission1.esp  phase_rasputin_vendor_main   goto the vendor (the start)
#   act_cosmo_m6_rasputin_mission2.esp  phase_rasputin_intro         goto the terminal, the hall
#   act_cosmo_m6_rasputin_mission3.esp  phase_rasputin_boss          kill the boss
#   act_cosmo_m6_rasputin_mission4.esp  phase_rasputin_final         the end (inferred)
#
# The encounters are the mission's own bundles. Two have a name (the FNV-1 of the file name is the
# bundle's group id; the names were recovered by hashing candidates against the export's group
# ids, see the README); the two road bundles have none and are files named for their group id.

@activity_bundle("act_cosmo_m6_rasputin")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rasputin is
# slice set 136). The three public slices of the walk (sets 48, 88 and 144) have no name found:
# they are written by their region hash. One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 48 and move 48, 88, 144, 136. The first phase plays in
# the start slice, the intro in 144 and the boss and the last phase in rasputin (136); a goto
# objective is done after the party enters its destination slice (the first goto completes around
# the entry to 144, the intro's goto is active in 144 and then 136). The capture is of one run: it
# gives the order and the slices, not timings, and no timing is taken from it.
@activity("act_cosmo_m6_rasputin")
@start_slice(0x6AA103C6, "phase_rasputin_vendor_main")
@phase("phase_rasputin_vendor_main", 0x6AA103C6)
@phase("phase_rasputin_intro", 0xB909C7B2)
@phase("phase_rasputin_boss", "rasputin")
@phase("phase_rasputin_final", "rasputin")

act_cosmo_m6_rasputin_mission1 phase_rasputin_vendor_main
act_cosmo_m6_rasputin_mission2 phase_rasputin_intro
act_cosmo_m6_rasputin_mission3 phase_rasputin_boss
act_cosmo_m6_rasputin_mission4 phase_rasputin_final

@startup()
script ss_act_cosmo_m6_rasputin():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
