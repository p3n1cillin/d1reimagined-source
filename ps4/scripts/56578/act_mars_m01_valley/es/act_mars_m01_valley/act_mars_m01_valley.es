# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m01_valley\act_mars_m01_valley.es
#
# Exclusion Zone (world act_mars_m01_valley; activity 196 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# act_mars_m01_valley: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the place of the first phase (phase_plains_cinematic) is inferred; the flow inside a phase is
# read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see
# the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue
# and music sequences, its cinematic playback and checkpoints are not written.
#
#   act_mars_m01_valley_mission1.esp  phase_plains_cinematic       the opening cutscene (inferred first)
#   act_mars_m01_valley_mission2.esp  phase_plains_intro           the vent, the control
#   act_mars_m01_valley_mission3.esp  phase_plains_base            kill the base
#   act_mars_m01_valley_mission4.esp  phase_checkpoint             goto the checkpoint, the console
#   act_mars_m01_valley_mission5.esp  phase_checkpoint_boss        the boss, the loot
#   act_mars_m01_valley_mission6.esp  phase_valley                 the monitor (the end)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_mars_m01_valley")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is
# slice sets 144 and 145 (one hash for both), cabal_checkpoint 24 and valley 208). One run of the
# live capture (Xbox 360, build 51539; label capture) shows the party start in slice 145 and move
# 144, 8, 24, 208. A phase's region here is the slice its first objective is served in in that
# run. The capture is of one run: it gives the order and the slices, not timings, and no timing is
# taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_mars_m01_valley")
@start_slice("plains", "phase_plains_cinematic")
@phase("phase_plains_cinematic", "plains")
@phase("phase_plains_intro", "plains")
@phase("phase_plains_base", "plains")
@phase("phase_checkpoint", "plains")
@phase("phase_checkpoint_boss", "cabal_checkpoint")
@phase("phase_valley", "cabal_checkpoint")

act_mars_m01_valley_mission1 phase_plains_cinematic
act_mars_m01_valley_mission2 phase_plains_intro
act_mars_m01_valley_mission3 phase_plains_base
act_mars_m01_valley_mission4 phase_checkpoint
act_mars_m01_valley_mission5 phase_checkpoint_boss
act_mars_m01_valley_mission6 phase_valley

@startup()
script ss_act_mars_m01_valley():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
