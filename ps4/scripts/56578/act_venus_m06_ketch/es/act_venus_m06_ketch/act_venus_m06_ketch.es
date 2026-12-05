# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m06_ketch\act_venus_m06_ketch.es
#
# Scourge of Winter (world act_venus_m06_ketch; activity 191 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# act_venus_m06_ketch: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture; another run
# agrees); the place of the last phase (phase_ketch_outro) is inferred; the flow inside a phase is
# read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see
# the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue
# and music sequences, its cinematics and checkpoints are not written.
#
#   act_venus_m06_ketch_mission1.esp  phase_thieves_den_hunt_kell  go to the den, kill Kell
#   act_venus_m06_ketch_mission2.esp  phase_ketch_infiltrate       go to the dock, infiltrate the ketch
#   act_venus_m06_ketch_mission3.esp  phase_ketch_goto_throne      go to the throne
#   act_venus_m06_ketch_mission4.esp  phase_ketch_kill_captain     kill the captain
#   act_venus_m06_ketch_mission5.esp  phase_ketch_outro            the end (inferred: the outro)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README; the dock's bundle has no name found and its file
# is named for its group id).

@activity_bundle("act_venus_m06_ketch")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: thieves_den is
# slice set 184, dock 48, ketch 88; the public slice set 24 the mission starts in has no name
# found, so the script writes its region hash). The live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 24 (agreeing with the activity table) and move 24, 72 (a
# transit slice), 184, 48, 88. A phase's region here is the slice its own name or its last
# objective carries, the first phase the start slice: the first goto is active in 24 and done
# after the party enters 184, the dock goto is active in 184 and done on entering 48. The capture
# is of one run (another run agrees): it gives the order and the slices, not timings, and no
# timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_venus_m06_ketch")
@start_slice(0x8E80D8BE, "phase_thieves_den_hunt_kell")
@phase("phase_thieves_den_hunt_kell", 0x8E80D8BE)
@phase("phase_ketch_infiltrate", "dock")
@phase("phase_ketch_goto_throne", "ketch")
@phase("phase_ketch_kill_captain", "ketch")
@phase("phase_ketch_outro", "ketch")

act_venus_m06_ketch_mission1 phase_thieves_den_hunt_kell
act_venus_m06_ketch_mission2 phase_ketch_infiltrate
act_venus_m06_ketch_mission3 phase_ketch_goto_throne
act_venus_m06_ketch_mission4 phase_ketch_kill_captain
act_venus_m06_ketch_mission5 phase_ketch_outro

@startup()
script ss_act_venus_m06_ketch():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
