# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m06_subway\act_mars_m06_subway.es
#
# A Rising Tide (world act_mars_m06_subway; activity 202 and the activities that name the same
# world). The root starts nothing of its own: it declares the eight phase rows of its bundle
# (named act_mars_m06_subway: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the two lobby objectives overlap in that run and are run one after the other here; the
# flow inside a phase is read from row names and is ours or inferred wherever it says so. It is
# not Bungie's script (see the README beside the scripts). The bundle lists the phases in no
# order. The mission's dialogue and music sequences and checkpoints are not written.
#
#   act_mars_m06_subway_mission1.esp  phase_m06_battleground_goto      goto the battleground (the start)
#   act_mars_m06_subway_mission2.esp  phase_m06_battleground           the battleground interaction
#   act_mars_m06_subway_mission3.esp  phase_m06_lobby_goto             goto the lobby
#   act_mars_m06_subway_mission4.esp  phase_m06_lobby_s                the south trigger
#   act_mars_m06_subway_mission5.esp  phase_m06_lobby_n                the north trigger
#   act_mars_m06_subway_mission6.esp  phase_m06_subway_goto            goto the subway
#   act_mars_m06_subway_mission7.esp  phase_m06_subway                 the warp gates, the clear
#   act_mars_m06_subway_mission8.esp  phase_m06_subway_close           the subway interaction (the end)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_mars_m06_subway")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is
# slice set 144, battleground 8, lobby 96 and subway 176; slices 16 (bg_ruin) and 192 (transit)
# are passed through and are no phase's region). One run of the live capture (Xbox 360, build
# 51539; label capture) shows the party start in slice 144 and move 144, 8, 16, 192, 96, 176. A
# phase's region here is the slice its first objective is served in in that run. The capture is of
# one run: it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_mars_m06_subway")
@start_slice("plains", "phase_m06_battleground_goto")
@phase("phase_m06_battleground_goto", "plains")
@phase("phase_m06_battleground", "battleground")
@phase("phase_m06_lobby_goto", "battleground")
@phase("phase_m06_lobby_s", "lobby")
@phase("phase_m06_lobby_n", "lobby")
@phase("phase_m06_subway_goto", "lobby")
@phase("phase_m06_subway", "subway")
@phase("phase_m06_subway_close", "subway")

act_mars_m06_subway_mission1 phase_m06_battleground_goto
act_mars_m06_subway_mission2 phase_m06_battleground
act_mars_m06_subway_mission3 phase_m06_lobby_goto
act_mars_m06_subway_mission4 phase_m06_lobby_s
act_mars_m06_subway_mission5 phase_m06_lobby_n
act_mars_m06_subway_mission6 phase_m06_subway_goto
act_mars_m06_subway_mission7 phase_m06_subway
act_mars_m06_subway_mission8 phase_m06_subway_close

@startup()
script ss_act_mars_m06_subway():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
