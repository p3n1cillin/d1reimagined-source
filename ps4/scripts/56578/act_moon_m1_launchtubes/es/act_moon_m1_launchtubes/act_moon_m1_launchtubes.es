# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m1_launchtubes\act_moon_m1_launchtubes.es
#
# The Dark Beyond (world act_moon_m1_launchtubes; activity 174 and the activities that name the
# same world). The root starts nothing of its own: it declares the nine phase rows of its bundle
# (named act_moon_m1_launchtubes: the FNV-1 of that name is the bundle's group id) in the order
# they are played, and each phase is the mission file beside it. Authored for this project from
# the rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the places of the first phase (phase_intro_cin, the introduction cinematic) and of
# phase_4_launchtubes (its cinematic, between the door and the fifth phase) are inferred, and
# phase_launchtubes_complete is the last by the capture; the flow inside a phase is read from row
# names and is ours or inferred wherever it says so. It is not Bungie's script (see the README
# beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics' contents and checkpoints are not written.
#
#   act_moon_m1_launchtubes_mission1.esp  phase_intro_cin              the introduction cinematic (inferred first)
#   act_moon_m1_launchtubes_mission2.esp  phase_1_accelerator          explore, the button, defend
#   act_moon_m1_launchtubes_mission3.esp  phase_moonbase               the moonbase terminal
#   act_moon_m1_launchtubes_mission4.esp  phase_goto_launchtubes       go to the launch tubes
#   act_moon_m1_launchtubes_mission5.esp  phase_3_launchtubes          find the Guardian, the button
#   act_moon_m1_launchtubes_mission6.esp  phase_door_launchtubes       kill them all at the gate
#   act_moon_m1_launchtubes_mission7.esp  phase_4_launchtubes          the cinematic (inferred here)
#   act_moon_m1_launchtubes_mission8.esp  phase_5_launchtubes          the ghost trigger, the kill
#   act_moon_m1_launchtubes_mission9.esp  phase_launchtubes_complete   the ghost button, the end
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and from when, is capture (see the README). The sequence and audio bundles
# are not written.

@activity_bundle("act_moon_m1_launchtubes")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is
# slice sets 8 and 9, which share one hash, launchtubes 24 and 25, which share another, and
# moonbase 48). One run of the live capture (Xbox 360, build 51539; label capture) shows the party
# start in slice 9 (the activity table's start; its private start, 8, is seen afterwards) and move
# 9, 8, 48, 24, 25, 24. A phase's region here is the slice its first objective is active in: the
# introduction, the accelerator and the moonbase terminal phases in accelerator (the terminal
# objective is active in 8 until 48 is entered), the walk to the launch tubes in moonbase (48),
# and the rest in launchtubes. The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_moon_m1_launchtubes")
@start_slice("accelerator", "phase_intro_cin")
@phase("phase_intro_cin", "accelerator")
@phase("phase_1_accelerator", "accelerator")
@phase("phase_moonbase", "accelerator")
@phase("phase_goto_launchtubes", "moonbase")
@phase("phase_3_launchtubes", "launchtubes")
@phase("phase_door_launchtubes", "launchtubes")
@phase("phase_4_launchtubes", "launchtubes")
@phase("phase_5_launchtubes", "launchtubes")
@phase("phase_launchtubes_complete", "launchtubes")

act_moon_m1_launchtubes_mission1 phase_intro_cin
act_moon_m1_launchtubes_mission2 phase_1_accelerator
act_moon_m1_launchtubes_mission3 phase_moonbase
act_moon_m1_launchtubes_mission4 phase_goto_launchtubes
act_moon_m1_launchtubes_mission5 phase_3_launchtubes
act_moon_m1_launchtubes_mission6 phase_door_launchtubes
act_moon_m1_launchtubes_mission7 phase_4_launchtubes
act_moon_m1_launchtubes_mission8 phase_5_launchtubes
act_moon_m1_launchtubes_mission9 phase_launchtubes_complete

@startup()
script ss_act_moon_m1_launchtubes():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
