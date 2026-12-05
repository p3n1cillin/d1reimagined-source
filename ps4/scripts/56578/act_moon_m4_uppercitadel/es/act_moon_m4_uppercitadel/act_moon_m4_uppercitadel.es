# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m4_uppercitadel\act_moon_m4_uppercitadel.es
#
# The Sword of Crota (world act_moon_m4_uppercitadel; activity 178 and the activities that name
# the same world). The root starts nothing of its own: it declares the six phase rows of its
# bundle (named act_moon_m4_uppercitadel: the FNV-1 of that name is the bundle's group id) in the
# order they are played, and each phase is the mission file beside it. Authored for this project
# from the rows of the content export; the start slice, the objective order and the slice sequence
# come from the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the last phase (phase_m4_uppercitadel_close) is inferred; the flow inside
# a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   act_moon_m4_uppercitadel_mission1.esp  phase_m4_hellmouth_goto          go to the Hellmouth
#   act_moon_m4_uppercitadel_mission2.esp  phase_m4_hellmouth               go to the henge, kill
#   act_moon_m4_uppercitadel_mission3.esp  phase_m4_uppercitadel_goto       go to the Upper Citadel
#   act_moon_m4_uppercitadel_mission4.esp  phase_m4_uppercitadel            trigger, clear, the relic
#   act_moon_m4_uppercitadel_mission5.esp  phase_m4_uppercitadel_darkness   the chain room
#   act_moon_m4_uppercitadel_mission6.esp  phase_m4_uppercitadel_close      the end (inferred: the close)
#
# The encounter is the mission's own bundle, in the file named for its bundle (the FNV-1 of the
# file name is the bundle's group id; the name was recovered by hashing candidates against the
# export's group ids, see the README).

@activity_bundle("act_moon_m4_uppercitadel")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: accelerator is
# slice set 8, hellmouth 16, uppercitadel 96). The live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 8 (the activity table's private_start of 24 is never
# seen) and move 8, 16, 96. A phase's region here is the slice its own name carries, the first
# phase the start slice; the first goto is active in 8 and the Upper Citadel goto in 16 (done
# after the party enters 96). The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_moon_m4_uppercitadel")
@start_slice("accelerator", "phase_m4_hellmouth_goto")
@phase("phase_m4_hellmouth_goto", "accelerator")
@phase("phase_m4_hellmouth", "hellmouth")
@phase("phase_m4_uppercitadel_goto", "uppercitadel")
@phase("phase_m4_uppercitadel", "uppercitadel")
@phase("phase_m4_uppercitadel_darkness", "uppercitadel")
@phase("phase_m4_uppercitadel_close", "uppercitadel")

act_moon_m4_uppercitadel_mission1 phase_m4_hellmouth_goto
act_moon_m4_uppercitadel_mission2 phase_m4_hellmouth
act_moon_m4_uppercitadel_mission3 phase_m4_uppercitadel_goto
act_moon_m4_uppercitadel_mission4 phase_m4_uppercitadel
act_moon_m4_uppercitadel_mission5 phase_m4_uppercitadel_darkness
act_moon_m4_uppercitadel_mission6 phase_m4_uppercitadel_close

@startup()
script ss_act_moon_m4_uppercitadel():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
