# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m5_strength\act_moon_m5_strength.es
#
# Chamber of Night (world act_moon_m5_strength; activity 180 and the activities that name the same
# world). The root starts nothing of its own: it declares the eight phase rows of its bundle
# (named act_moon_m5_strength: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the cinematic phase (phase_cinematic) is inferred from the slice that run
# shows; the flow inside a phase is read from row names and is ours or inferred wherever it says
# so. It is not Bungie's script (see the README beside the scripts). The bundle lists the phases
# in no order. The mission's dialogue and music sequences and checkpoints are not written.
#
#   act_moon_m5_strength_mission1.esp  phase_2_hellmouth          the Hellmouth interactions (the start)
#   act_moon_m5_strength_mission2.esp  phase_goto_launchtubes     goto the launch tubes
#   act_moon_m5_strength_mission3.esp  phase_3_launchtubes        the cinematic trigger
#   act_moon_m5_strength_mission4.esp  phase_cinematic            the cinematic (inferred)
#   act_moon_m5_strength_mission5.esp  phase_goto_strength        goto Strength
#   act_moon_m5_strength_mission6.esp  phase_strength_start       the ritual trigger
#   act_moon_m5_strength_mission7.esp  phase_4_strength           kill, the jammer
#   act_moon_m5_strength_mission8.esp  phase_strength_complete    the button (the end)
#
# The encounters are the mission's own bundles: enc_strength_m5 in the file named for its bundle
# (the FNV-1 of the file name is the bundle's group id; the name was recovered by hashing
# candidates against the export's group ids, see the README) and two without a name found, each a
# file named for its group id. Which phase and objective a squad belongs to is ours; that one run
# of the live capture serves it, and in which order, is capture (see the README).

@activity_bundle("act_moon_m5_strength")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is
# slice set 8, hellmouth 16, launchtubes 24 and 25 (one hash for both), strength 88). One run of
# the live capture (Xbox 360, build 51539; label capture) shows the party start in slice 16 and
# move 16, 48, 24, 25 (the cinematic), 24, 88. A phase's region here is the slice its first
# objective is served in in that run. The capture is of one run: it gives the order and the
# slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_moon_m5_strength")
@start_slice("hellmouth", "phase_2_hellmouth")
@phase("phase_2_hellmouth", "hellmouth")
@phase("phase_goto_launchtubes", "hellmouth")
@phase("phase_3_launchtubes", "launchtubes")
@phase("phase_cinematic", "launchtubes")
@phase("phase_goto_strength", "launchtubes")
@phase("phase_strength_start", "strength")
@phase("phase_4_strength", "strength")
@phase("phase_strength_complete", "strength")

act_moon_m5_strength_mission1 phase_2_hellmouth
act_moon_m5_strength_mission2 phase_goto_launchtubes
act_moon_m5_strength_mission3 phase_3_launchtubes
act_moon_m5_strength_mission4 phase_cinematic
act_moon_m5_strength_mission5 phase_goto_strength
act_moon_m5_strength_mission6 phase_strength_start
act_moon_m5_strength_mission7 phase_4_strength
act_moon_m5_strength_mission8 phase_strength_complete

@startup()
script ss_act_moon_m5_strength():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
