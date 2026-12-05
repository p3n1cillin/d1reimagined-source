# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m05_warbase\act_mars_m05_warbase.es
#
# The Garden's Spire (world act_mars_m05_warbase; activity 200 and the activities that name the
# same world). The root starts nothing of its own: it declares the nine phase rows of its bundle
# (named act_mars_m05_warbase: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (phase_warbase_complete) is inferred; the flow inside a
# phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences and checkpoints are not written.
#
#   act_mars_m05_warbase_mission1.esp  phase_1_rubicon_goto         goto the Rubicon (the start)
#   act_mars_m05_warbase_mission2.esp  phase_3_mesa_goto            goto the mesa
#   act_mars_m05_warbase_mission3.esp  phase_4_mesa                 the mesa button
#   act_mars_m05_warbase_mission4.esp  phase_5_gatehouse_goto       goto the gatehouse
#   act_mars_m05_warbase_mission5.esp  phase_6_gatehouse            the wall, the ambush, the door button
#   act_mars_m05_warbase_mission6.esp  phase_7_warbase_goto         goto the warbase
#   act_mars_m05_warbase_mission7.esp  phase_7_5_warbase            ascend, clear the bridge
#   act_mars_m05_warbase_mission8.esp  phase_8_warbase              button, kill the boss, button
#   act_mars_m05_warbase_mission9.esp  phase_warbase_complete       the end (inferred last)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_mars_m05_warbase")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is
# slice set 144, rubicon 160, mesa 112, gatehouse 72 and warbase 224). One run of the live capture
# (Xbox 360, build 51539; label capture) shows the party start in slice 144 and move 144, 8, 160,
# 112, 72, 224 (slice 8 is passed through). A phase's region here is the slice its first objective
# is served in in that run. The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_mars_m05_warbase")
@start_slice("plains", "phase_1_rubicon_goto")
@phase("phase_1_rubicon_goto", "plains")
@phase("phase_3_mesa_goto", "rubicon")
@phase("phase_4_mesa", "mesa")
@phase("phase_5_gatehouse_goto", "mesa")
@phase("phase_6_gatehouse", "gatehouse")
@phase("phase_7_warbase_goto", "gatehouse")
@phase("phase_7_5_warbase", "warbase")
@phase("phase_8_warbase", "warbase")
@phase("phase_warbase_complete", "warbase")

act_mars_m05_warbase_mission1 phase_1_rubicon_goto
act_mars_m05_warbase_mission2 phase_3_mesa_goto
act_mars_m05_warbase_mission3 phase_4_mesa
act_mars_m05_warbase_mission4 phase_5_gatehouse_goto
act_mars_m05_warbase_mission5 phase_6_gatehouse
act_mars_m05_warbase_mission6 phase_7_warbase_goto
act_mars_m05_warbase_mission7 phase_7_5_warbase
act_mars_m05_warbase_mission8 phase_8_warbase
act_mars_m05_warbase_mission9 phase_warbase_complete

@startup()
script ss_act_mars_m05_warbase():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
