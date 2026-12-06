# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_bonzo_dlc01\quest_bonzo_dlc01.es
#
# Fist of Crota (world quest_bonzo_dlc01; activity 207 and the activities that name the same
# world). The root starts nothing of its own: it declares the two phase rows of its bundle (named
# quest_bonzo_dlc01: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the flow inside a phase is read from row names and is ours or inferred wherever it says so. It
# is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no
# order. The mission's dialogue and music sequences, its cinematics and checkpoints are not
# written.
#
#   quest_bonzo_dlc01_mission1.esp  goto_bonzo_phase00     go to the grotto (the start)
#   quest_bonzo_dlc01_mission2.esp  kill_bonzo_phase01     approach and kill Bonzo
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The dialogue and music
# bundle (0xda7309d3) and the other slice bundles (0x7556a7bb and the rest) are not written.

@activity_bundle("quest_bonzo_dlc01")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: blast is slice
# set 16, refinery 152 and hive_shore 120). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 16 (the fixture's, private) and move 16, 152, 120.
# A phase's region here is the slice its first objective is served in: the walk to the grotto in
# blast (16, then 152 and 120) and the last phase in hive_shore (120); slice 152 is passed through
# and has no phase of its own. The capture is of one run: it gives the order and the slices, not
# timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("quest_bonzo_dlc01")
@start_slice("blast", "goto_bonzo_phase00")
@phase("goto_bonzo_phase00", "blast")
@phase("kill_bonzo_phase01", "hive_shore")

quest_bonzo_dlc01_mission1 goto_bonzo_phase00
quest_bonzo_dlc01_mission2 kill_bonzo_phase01

@startup()
script ss_quest_bonzo_dlc01():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
