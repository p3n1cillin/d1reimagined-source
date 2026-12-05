# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_destroyer\mission_destroyer.es
#
# Summoner's Circle (world mission_destroyer; activity 240 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# mission_destroyer: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the place of the outro phase (phase_destroyer_outro) is inferred; the flow inside a phase is
# read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see
# the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue
# and music sequences, its cinematics and checkpoints are not written.
#
#   mission_destroyer_mission1.esp  goto_block_phase         go to the block (the start)
#   mission_destroyer_mission2.esp  recon_core_phase         recon the core, collect the loot
#   mission_destroyer_mission3.esp  contain_block_phase      carry, get the key, place the key
#   mission_destroyer_mission4.esp  kraken_block_phase       kill the Kraken
#   mission_destroyer_mission5.esp  phase_destroyer_outro    the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The other slice bundles
# (0x92fe2532, 0xeb839ccf and the rest) are not written.

@activity_bundle("mission_destroyer")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is
# slice set 8 and block slice set 0). One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 8 (the fixture's) and move 8, 152, 0. A phase's region
# here is the slice its first objective is served in: the walk to the block in breech (8) and the
# other phases in block (0); slice 152 is passed through and has no phase of its own. The capture
# is of one run: it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_destroyer")
@start_slice("breech", "goto_block_phase")
@phase("goto_block_phase", "breech")
@phase("recon_core_phase", "block")
@phase("contain_block_phase", "block")
@phase("kraken_block_phase", "block")
@phase("phase_destroyer_outro", "block")

mission_destroyer_mission1 goto_block_phase
mission_destroyer_mission2 recon_core_phase
mission_destroyer_mission3 contain_block_phase
mission_destroyer_mission4 kraken_block_phase
mission_destroyer_mission5 phase_destroyer_outro

@startup()
script ss_mission_destroyer():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
