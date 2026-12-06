# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_safari\quest_safari.es
#
# Wolves' Gambit (world quest_safari; activity 223 and the activities that name the same world).
# The root starts nothing of its own: it declares the five phase rows of its bundle (named
# quest_safari: the FNV-1 of that name is the bundle's group id) in the order they are played, and
# each phase is the mission file beside it. Authored for this project from the rows of the content
# export; the start slice, the objective order and the slice sequence come from one run of the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture); the place of
# the first and the last phase (phase_headlands and phase_raid_bridge_end) is inferred; the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   quest_safari_mission1.esp  phase_headlands            the headlands (the start, inferred)
#   quest_safari_mission2.esp  phase_baby_ruins           the trough in the baby ruins
#   quest_safari_mission3.esp  phase_raid_bridge          the vault, the trough, kill the captain
#   quest_safari_mission4.esp  phase_raid_bridge_boss     kill them all
#   quest_safari_mission5.esp  phase_raid_bridge_end      the end (inferred last)
#
# The encounters are the mission's own bundle; it has no name found, so it is a file named for its
# group id. Which phase and objective a squad belongs to is ours; that one run of the live capture
# serves it, and in which order, is capture (see the README). The slice-80 content (headlands) is
# another player's public instance's in that run, not ours, and is not written; the other slice
# bundles, among them the group 0x726e51de (its squads never change in that run, and it holds rows
# the 56578 export lacks), are not written.

@activity_bundle("quest_safari")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: headlands is
# slice set 80, warp_ruins 224, baby_ruins 16 and raid_bridge 128). One run of the live capture
# (Xbox 360, build 51539; label capture) shows the party start in slice 80 (public, the fixture's)
# and move 80, 224, 16, 128. A phase's region here is the slice set named like its phase: the
# first phase in headlands (80), the baby ruins phase in baby_ruins (16) and the bridge phases in
# raid_bridge (128); slice 224 (warp_ruins) is passed through and has no phase of its own. The
# capture is of one run: it gives the order and the slices, not timings, and no timing is taken
# from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("quest_safari")
@start_slice("headlands", "phase_headlands")
@phase("phase_headlands", "headlands")
@phase("phase_baby_ruins", "baby_ruins")
@phase("phase_raid_bridge", "raid_bridge")
@phase("phase_raid_bridge_boss", "raid_bridge")
@phase("phase_raid_bridge_end", "raid_bridge")

quest_safari_mission1 phase_headlands
quest_safari_mission2 phase_baby_ruins
quest_safari_mission3 phase_raid_bridge
quest_safari_mission4 phase_raid_bridge_boss
quest_safari_mission5 phase_raid_bridge_end

@startup()
script ss_quest_safari():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
