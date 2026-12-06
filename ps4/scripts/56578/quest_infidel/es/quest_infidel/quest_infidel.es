# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_infidel\quest_infidel.es
#
# The Silent Fang (world quest_infidel; activity 220 and the activities that name the same world).
# The root starts nothing of its own: it declares the four phase rows of its bundle (named
# quest_infidel: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the
# place of the first and the last phase (phase_graveyard and phase_highway_end) is inferred; the
# flow inside a phase is read from row names and is ours or inferred wherever it says so. It is
# not Bungie's script (see the README beside the scripts). The bundle lists the phases in no
# order. The mission's dialogue and music sequences, its cinematics and checkpoints are not
# written.
#
#   quest_infidel_mission1.esp  phase_graveyard          the graveyard (the start, inferred)
#   quest_infidel_mission2.esp  phase_breach             the first cliff
#   quest_infidel_mission3.esp  phase_highway            the cliff, kill the captain, the final wave
#   quest_infidel_mission4.esp  phase_highway_end        the end (inferred last)
#
# The encounters are the mission's own bundles; neither has a name found, so each is a file named
# for its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The slice-96 content
# (graveyard) is the public instance's, not ours, and is not written; the breach bundle shared
# with other worlds (0x4e11ec55) and the other slice bundles are not written.

@activity_bundle("quest_infidel")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: graveyard is
# slice set 96, breach 24 and highway 112). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 96 (public, the fixture's) and move 96, 24, 112. A
# phase's region here is the slice its first objective is served in: the first two phases in
# graveyard (96) and the highway phases in highway (112); the slice of the highway phase's first
# objective is not stated, so its region is the slice its later objectives are served in (open).
# The capture is of one run: it gives the order and the slices, not timings, and no timing is
# taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("quest_infidel")
@start_slice("graveyard", "phase_graveyard")
@phase("phase_graveyard", "graveyard")
@phase("phase_breach", "graveyard")
@phase("phase_highway", "highway")
@phase("phase_highway_end", "highway")

quest_infidel_mission1 phase_graveyard
quest_infidel_mission2 phase_breach
quest_infidel_mission3 phase_highway
quest_infidel_mission4 phase_highway_end

@startup()
script ss_quest_infidel():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
