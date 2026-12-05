# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m05_vault\act_venus_m05_vault.es
#
# The Archive (world act_venus_m05_vault; activity 189 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# act_venus_m05_vault: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of
# the last phase (phase_vault_outro) is inferred; the flow inside a phase is read from row names
# and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside
# the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics and checkpoints are not written.
#
#   act_venus_m05_vault_mission1.esp  phase_goto_archive           go to the Archive
#   act_venus_m05_vault_mission2.esp  phase_archive_objective01    kill the Fallen, open the door
#   act_venus_m05_vault_mission3.esp  phase_goto_vault             go to the vault core
#   act_venus_m05_vault_mission4.esp  phase_vault_objective02      defend the terminal, repair twice, kill, use the terminal
#   act_venus_m05_vault_mission5.esp  phase_vault_outro            the end (inferred: the outro)
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README).

@activity_bundle("act_venus_m05_vault")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: archive is
# slice set 0, vault 208; the public slice set 24 the mission starts in has no name found, so the
# script writes its region hash). The live capture (Xbox 360, build 51539; label capture) shows
# the party start in slice 24 (agreeing with the activity table) and move 24, 160, 64, 120 (a
# public walk across Venus), 0 (the interior) and 208 (the vault). The first phase plays in the
# start slice (its goto is done when the party enters slice 0, by its trigger); the other phases
# play in the slice their own name carries. The capture is of one run: it gives the order and the
# slices, not timings, and no timing is taken from it.
@activity("act_venus_m05_vault")
@start_slice(0x8E80D8BE, "phase_goto_archive")
@phase("phase_goto_archive", 0x8E80D8BE)
@phase("phase_archive_objective01", "archive")
@phase("phase_goto_vault", "vault")
@phase("phase_vault_objective02", "vault")
@phase("phase_vault_outro", "vault")

act_venus_m05_vault_mission1 phase_goto_archive
act_venus_m05_vault_mission2 phase_archive_objective01
act_venus_m05_vault_mission3 phase_goto_vault
act_venus_m05_vault_mission4 phase_vault_objective02
act_venus_m05_vault_mission5 phase_vault_outro

@startup()
script ss_act_venus_m05_vault():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
