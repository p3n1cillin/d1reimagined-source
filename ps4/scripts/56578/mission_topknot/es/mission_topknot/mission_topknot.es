# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot.es
#
# Regicide (world mission_topknot; activity 273 and the activities that name the same world). The
# root starts nothing of its own: it declares the ten phase rows of its bundle (named
# mission_topknot: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the
# place of the outro phase (phase_topknot_cri_outro) is inferred; the flow inside a phase is read
# from row names and is ours or inferred wherever it says so. It is not Bungie's script (see the
# README beside the scripts). The bundle lists the phases in no order. The mission's dialogue and
# music sequences, its cinematics (but the outro's) and checkpoints are not written.
#
#   mission_topknot_mission1.esp  phase_topknot_goto_wall            go to the wall (the start)
#   mission_topknot_mission2.esp  phase_topknot_assault_wall         assault the wall, enter the gateway
#   mission_topknot_mission3.esp  phase_topknot_goto_tower           go to the tower
#   mission_topknot_mission4.esp  phase_topknot_assault_tower        assault the tower
#   mission_topknot_mission5.esp  phase_topknot_henchmen_tower       pursue Oryx, kill the henchmen
#   mission_topknot_mission6.esp  phase_topknot_goto_shroud          go to the shroud
#   mission_topknot_mission7.esp  phase_topknot_goto_orb             go to the orb
#   mission_topknot_mission8.esp  phase_topknot_deadking_opening_orb the Dead King, the opening stage
#   mission_topknot_mission9.esp  phase_topknot_deadking_closing_orb the Dead King, the closing stage
#   mission_topknot_mission10.esp  phase_topknot_cri_outro            the outro cinematic (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The patrol bundle
# (0x4e8d6ed0) is a public-style set of patrol encounters that one run of the live capture serves
# on the mission host; it is written as that run shows it. The other slice bundles (0xabd45f37,
# 0x41b37e9c, 0x92fe2532, 0x50e92c05, 0x6c4aec54 and the rest) are not written.

@activity_bundle("mission_topknot")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is
# slice set 8, wall 152, block 0, tower 136, shroud 128, and orb slice sets 104 and 105, which
# share one hash). One run of the live capture (Xbox 360, build 51539; label capture) shows the
# party start in slice 8 (the fixture's) and move 8, 152, 0, 136, 128, 104, 105 (the completion).
# A phase's region here is the slice its first objective is served in: the walk to the wall in
# breech (8), the wall assault in wall (152), the walk to the tower in block (0), the tower phases
# and the walks to the shroud and the orb in tower (136) and the Dead King's two stages and the
# outro in orb (104). The capture is of one run: it gives the order and the slices, not timings,
# and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_topknot")
@start_slice("breech", "phase_topknot_goto_wall")
@phase("phase_topknot_goto_wall", "breech")
@phase("phase_topknot_assault_wall", "wall")
@phase("phase_topknot_goto_tower", "block")
@phase("phase_topknot_assault_tower", "tower")
@phase("phase_topknot_henchmen_tower", "tower")
@phase("phase_topknot_goto_shroud", "tower")
@phase("phase_topknot_goto_orb", "tower")
@phase("phase_topknot_deadking_opening_orb", "orb")
@phase("phase_topknot_deadking_closing_orb", "orb")
@phase("phase_topknot_cri_outro", "orb")

mission_topknot_mission1 phase_topknot_goto_wall
mission_topknot_mission2 phase_topknot_assault_wall
mission_topknot_mission3 phase_topknot_goto_tower
mission_topknot_mission4 phase_topknot_assault_tower
mission_topknot_mission5 phase_topknot_henchmen_tower
mission_topknot_mission6 phase_topknot_goto_shroud
mission_topknot_mission7 phase_topknot_goto_orb
mission_topknot_mission8 phase_topknot_deadking_opening_orb
mission_topknot_mission9 phase_topknot_deadking_closing_orb
mission_topknot_mission10 phase_topknot_cri_outro

@startup()
script ss_mission_topknot():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
