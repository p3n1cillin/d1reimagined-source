# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m07_lowergarden\act_mars_m07_lowergarden.es
#
# The Black Garden (world act_mars_m07_lowergarden; activity 204 and the activities that name the
# same world; the follow-on cinematic, A Hero's Return, activity 206, is a separate activity and
# not part of this script). The root starts nothing of its own: it declares the ten phase rows of
# its bundle (named act_mars_m07_lowergarden: the FNV-1 of that name is the bundle's group id) in
# the order they are played, and each phase is the mission file beside it. Authored for this
# project from the rows of the content export; the start slice, the objective order and the slice
# sequence come from one run of the live capture (Xbox 360, build 51539) of this same world
# (provenance label capture); the places of the first phase (phase_plains), of the cinematic phase
# and of the last phase (phase_lowergarden_final) are inferred; the flow inside a phase is read
# from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the
# README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and
# music sequences, its cinematic playback and checkpoints are not written.
#
#   act_mars_m07_lowergarden_mission1.esp  phase_plains                   the start (inferred first)
#   act_mars_m07_lowergarden_mission2.esp  phase_valley                   goto the valley, kill, the gate
#   act_mars_m07_lowergarden_mission3.esp  phase_catacombs                goto the catacombs
#   act_mars_m07_lowergarden_mission4.esp  phase_uppergarden              the pit, kill the upper garden
#   act_mars_m07_lowergarden_mission5.esp  phase_lowergarden              goto, glyphs, kiosk, the heart
#   act_mars_m07_lowergarden_mission6.esp  phase_lowergarden_cinematic    the heart cinematic (inferred)
#   act_mars_m07_lowergarden_mission7.esp  phase_lowergarden_hopdown      kill (inferred activation)
#   act_mars_m07_lowergarden_mission8.esp  phase_lowergarden_darkness     kill (inferred activation)
#   act_mars_m07_lowergarden_mission9.esp  phase_lowergarden_climax       kill (inferred activation)
#   act_mars_m07_lowergarden_mission10.esp  phase_lowergarden_final        the end (inferred last)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_mars_m07_lowergarden")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is
# slice set 144, cabal_checkpoint 24, valley 208, catacombs 32, uppergarden 200 and lowergarden
# 104 and 105 (one hash for both)). One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 144 and move 144, 8, 24, 208, 32, 200, 104, 105 and back
# to 104 (slice 8 and 24 are passed through; 105 is the cinematic's detour). A phase's region here
# is the slice its first objective is served in in that run. The capture is of one run: it gives
# the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_mars_m07_lowergarden")
@start_slice("plains", "phase_plains")
@phase("phase_plains", "plains")
@phase("phase_valley", "plains")
@phase("phase_catacombs", "valley")
@phase("phase_uppergarden", "catacombs")
@phase("phase_lowergarden", "uppergarden")
@phase("phase_lowergarden_cinematic", "lowergarden")
@phase("phase_lowergarden_hopdown", "lowergarden")
@phase("phase_lowergarden_darkness", "lowergarden")
@phase("phase_lowergarden_climax", "lowergarden")
@phase("phase_lowergarden_final", "lowergarden")

act_mars_m07_lowergarden_mission1 phase_plains
act_mars_m07_lowergarden_mission2 phase_valley
act_mars_m07_lowergarden_mission3 phase_catacombs
act_mars_m07_lowergarden_mission4 phase_uppergarden
act_mars_m07_lowergarden_mission5 phase_lowergarden
act_mars_m07_lowergarden_mission6 phase_lowergarden_cinematic
act_mars_m07_lowergarden_mission7 phase_lowergarden_hopdown
act_mars_m07_lowergarden_mission8 phase_lowergarden_darkness
act_mars_m07_lowergarden_mission9 phase_lowergarden_climax
act_mars_m07_lowergarden_mission10 phase_lowergarden_final

@startup()
script ss_act_mars_m07_lowergarden():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
