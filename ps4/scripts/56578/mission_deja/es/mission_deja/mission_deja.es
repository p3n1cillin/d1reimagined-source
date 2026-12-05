# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_deja\mission_deja.es
#
# Lost to Light (world mission_deja; activity 238, the normal path, and the activities that name
# the same world; activity 230 is a derived cinematic row of it). The root starts nothing of its
# own: it declares the eleven phase rows of its bundle (named mission_deja: the FNV-1 of that name
# is the bundle's group id) in the order the export lists them, and each phase is the mission file
# beside it. Authored for this project from the rows of the content export; the start slice, the
# objective order and the slice sequence come from one run of the live capture (Xbox 360, build
# 51539) of this same world (provenance label capture); which phase holds which objective is
# inferred from the phases' names, and the flow inside a phase is read from row names and is ours
# or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts).
# The secret branch (the ketch objectives and the secret door; activity 239) is not in the normal
# path and is not scripted (open). The mission's music, its cinematics and checkpoints are not
# written.
#
#   mission_deja_mission1.esp  goto_selection_phase     go to the selection (the start)
#   mission_deja_mission2.esp  selection_entrance_phase the selection entrance
#   mission_deja_mission3.esp  selection_boss_phase     kill the boss, gather the shard
#   mission_deja_mission4.esp  selection_crystal_phase  the crystal (dummy objective)
#   mission_deja_mission5.esp  selection_escape_phase   escape the selection
#   mission_deja_mission6.esp  strength_escape_a_phase  pick up the key
#   mission_deja_mission7.esp  strength_escape_b_phase  escape again
#   mission_deja_mission8.esp  goto_launchtubes_phase   go to the launch tubes
#   mission_deja_mission9.esp  launchtubes_escape_a_phase the first ambush at the launch tubes
#   mission_deja_mission10.esp  launchtubes_escape_b_phase the second ambush at the launch tubes
#   mission_deja_mission11.esp  moonbay_phase            the moon bay (the end)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The bundles of the slices
# that run does not visit (0xd1250fdc and 0x61b7ee6b) are not used.

@activity_bundle("mission_deja")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: lowercitadel
# is slice set 40, strength 88, selection 80 and launchtubes 24). One run of the live capture
# (Xbox 360, build 51539; label capture) shows the party start in slice 40 and move 40, 88, 80,
# 88, 24. A phase's region here is the slice its first objective is served in; the phases that
# hold no objective take the slice the objectives around them are in, and the last three phases
# take launchtubes, the slice that run ends in (the last phase's own location, moonbay, is slice
# set 56, which that run does not visit). The capture is of one run: it gives the order and the
# slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_deja")
@start_slice("lowercitadel", "goto_selection_phase")
@phase("goto_selection_phase", "lowercitadel")
@phase("selection_entrance_phase", "selection")
@phase("selection_boss_phase", "selection")
@phase("selection_crystal_phase", "selection")
@phase("selection_escape_phase", "selection")
@phase("strength_escape_a_phase", "strength")
@phase("strength_escape_b_phase", "strength")
@phase("goto_launchtubes_phase", "strength")
@phase("launchtubes_escape_a_phase", "launchtubes")
@phase("launchtubes_escape_b_phase", "launchtubes")
@phase("moonbay_phase", "launchtubes")

mission_deja_mission1 goto_selection_phase
mission_deja_mission2 selection_entrance_phase
mission_deja_mission3 selection_boss_phase
mission_deja_mission4 selection_crystal_phase
mission_deja_mission5 selection_escape_phase
mission_deja_mission6 strength_escape_a_phase
mission_deja_mission7 strength_escape_b_phase
mission_deja_mission8 goto_launchtubes_phase
mission_deja_mission9 launchtubes_escape_a_phase
mission_deja_mission10 launchtubes_escape_b_phase
mission_deja_mission11 moonbay_phase

@startup()
script ss_mission_deja():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
