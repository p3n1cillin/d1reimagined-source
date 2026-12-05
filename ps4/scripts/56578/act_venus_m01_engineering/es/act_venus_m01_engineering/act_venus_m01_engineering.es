# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m01_engineering\act_venus_m01_engineering.es
#
# A Stranger's Call (world act_venus_m01_engineering; activity 184 and the activities that name
# the same world). The root starts nothing of its own: it declares the six phase rows of its
# bundle (named act_venus_m01_engineering: the FNV-1 of that name is the bundle's group id) in the
# order they are played, and each phase is the mission file beside it. Authored for this project
# from the rows of the content export; the start slice, the objective order and the slice sequence
# come from one run of the live capture (Xbox 360, build 51539) of this same world (provenance
# label capture); the places of the intro phase (phase_shattered_coast_intro, the cinematic of the
# start slice) and the outro phase (phase_engineering_outro) are inferred; the flow inside a phase
# is read from row names and is ours or inferred wherever it says so. It is not Bungie's script
# (see the README beside the scripts). The bundle lists the phases in no order. The mission's
# dialogue and music sequences and checkpoints are not written.
#
#   act_venus_m01_engineering_mission1.esp  phase_shattered_coast_intro      the intro cinematic (inferred first)
#   act_venus_m01_engineering_mission2.esp  phase_shattered_coast_sensors    the two sensors
#   act_venus_m01_engineering_mission3.esp  phase_entrance_goto              enter the academy
#   act_venus_m01_engineering_mission4.esp  phase_entrance_vex_conflux       the Vex block, kill the Vex
#   act_venus_m01_engineering_mission5.esp  phase_entrance_resist_vex        resist the Vex
#   act_venus_m01_engineering_mission6.esp  phase_engineering_outro          the outro cinematic (inferred last)
#
# The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the
# file name is the bundle's group id; the name was recovered by hashing candidates against the
# export's group ids, see the README). Which phase and objective a squad belongs to is ours; that
# one run of the live capture serves it, and in which order, is capture (see the README).

@activity_bundle("act_venus_m01_engineering")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# shattered_coast is slice sets 160 and 161 (one hash for both) and entrance 64 and 65 (one hash
# for both); slice set 24 is written by its region hash). One run of the live capture (Xbox 360,
# build 51539; label capture) shows the party start in slice 161 (the intro cinematic) and move
# 161, 24, 160, 64, 65 (the outro). A phase's region here is the slice its first objective is
# served in in that run. The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_venus_m01_engineering")
@start_slice("shattered_coast", "phase_shattered_coast_intro")
@phase("phase_shattered_coast_intro", "shattered_coast")
@phase("phase_shattered_coast_sensors", 0x8E80D8BE)
@phase("phase_entrance_goto", "shattered_coast")
@phase("phase_entrance_vex_conflux", "entrance")
@phase("phase_entrance_resist_vex", "entrance")
@phase("phase_engineering_outro", "entrance")

act_venus_m01_engineering_mission1 phase_shattered_coast_intro
act_venus_m01_engineering_mission2 phase_shattered_coast_sensors
act_venus_m01_engineering_mission3 phase_entrance_goto
act_venus_m01_engineering_mission4 phase_entrance_vex_conflux
act_venus_m01_engineering_mission5 phase_entrance_resist_vex
act_venus_m01_engineering_mission6 phase_engineering_outro

@startup()
script ss_act_venus_m01_engineering():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
