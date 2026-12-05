# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m02_southern_tides\act_venus_m02_southern_tides.es
#
# Ishtar Collective (world act_venus_m02_southern_tides; activity 187 and the activities that name
# the same world). The root starts nothing of its own: it declares the five phase rows of its
# bundle (named act_venus_m02_southern_tides: the FNV-1 of that name is the bundle's group id) in
# the order they are played, and each phase is the mission file beside it. Authored for this
# project from the rows of the content export; the start slice, the objective order and the slice
# sequence come from the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (phase_southern_tides_outro) is inferred; the flow inside
# a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   act_venus_m02_southern_tides_mission1.esp  phase00                      enter the bubble, collect loot
#   act_venus_m02_southern_tides_mission2.esp  phase_goto_tides             go to the tides
#   act_venus_m02_southern_tides_mission3.esp  phase01                      follow Vex, secure
#   act_venus_m02_southern_tides_mission4.esp  phase02                      analyze, defend, return
#   act_venus_m02_southern_tides_mission5.esp  phase_southern_tides_outro   the end (inferred: the outro)
#
# The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the
# file name is the bundle's group id; the name was recovered by hashing candidates against the
# export's group ids, see the README).

@activity_bundle("act_venus_m02_southern_tides")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: headlands is
# slice set 80, southern_tides 168; the public slice set 24 the mission starts in has no name
# found, so the script writes its region hash). The live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 24 (agreeing with the activity table) and move 24, 160,
# 80, 224, 168 (160 and 224 are transit slices). The first objective is active in slice 24 and
# done when the party enters the headlands; a phase's region here is the slice its own name
# carries, the first phase the start slice (the goto to the tides plays in 80 and 224 and is done
# on entering 168). The capture is of one run: it gives the order and the slices, not timings, and
# no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_venus_m02_southern_tides")
@start_slice(0x8E80D8BE, "phase00")
@phase("phase00", 0x8E80D8BE)
@phase("phase_goto_tides", "southern_tides")
@phase("phase01", "southern_tides")
@phase("phase02", "southern_tides")
@phase("phase_southern_tides_outro", "southern_tides")

act_venus_m02_southern_tides_mission1 phase00
act_venus_m02_southern_tides_mission2 phase_goto_tides
act_venus_m02_southern_tides_mission3 phase01
act_venus_m02_southern_tides_mission4 phase02
act_venus_m02_southern_tides_mission5 phase_southern_tides_outro

@startup()
script ss_act_venus_m02_southern_tides():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
