# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m3_lowercitadel\act_moon_m3_lowercitadel.es
#
# The World's Grave (world act_moon_m3_lowercitadel; activity 176 and the activities that name the
# same world). The root starts nothing of its own: it declares the five phase rows of its bundle
# (named act_moon_m3_lowercitadel: the FNV-1 of that name is the bundle's group id) in the order
# they are played, and each phase is the mission file beside it. Authored for this project from
# the rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (phase_strength_complete) is inferred; the flow inside a
# phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   act_moon_m3_lowercitadel_mission1.esp  phase_wisdom               goto the Lower Citadel (the start)
#   act_moon_m3_lowercitadel_mission2.esp  phase_lowercitadel         the ultra trigger, the loot
#   act_moon_m3_lowercitadel_mission3.esp  phase_strength             goto Strength, kill
#   act_moon_m3_lowercitadel_mission4.esp  phase_strength_b           interact, defend
#   act_moon_m3_lowercitadel_mission5.esp  phase_strength_complete    the end (inferred last)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README). Which phase and objective a squad belongs to is
# ours; that one run of the live capture serves it, and in which order, is capture (see the
# README).

@activity_bundle("act_moon_m3_lowercitadel")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is
# slice set 8, lowercitadel 40, strength 88, wisdom 104). One run of the live capture (Xbox 360,
# build 51539; label capture) shows the party start in slice 8 (the activity table's private_start
# of 24 is never seen) and move 8, 104, 40, 88. A phase's region here is the slice its first
# objective is served in in that run. The capture is of one run: it gives the order and the
# slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_moon_m3_lowercitadel")
@start_slice("accelerator", "phase_wisdom")
@phase("phase_wisdom", "accelerator")
@phase("phase_lowercitadel", "lowercitadel")
@phase("phase_strength", "lowercitadel")
@phase("phase_strength_b", "strength")
@phase("phase_strength_complete", "strength")

act_moon_m3_lowercitadel_mission1 phase_wisdom
act_moon_m3_lowercitadel_mission2 phase_lowercitadel
act_moon_m3_lowercitadel_mission3 phase_strength
act_moon_m3_lowercitadel_mission4 phase_strength_b
act_moon_m3_lowercitadel_mission5 phase_strength_complete

@startup()
script ss_act_moon_m3_lowercitadel():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
