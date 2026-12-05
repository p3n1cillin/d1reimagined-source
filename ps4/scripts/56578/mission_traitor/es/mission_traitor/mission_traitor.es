# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_traitor\mission_traitor.es
#
# Queen's Ransom (world mission_traitor; activity 218 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# mission_traitor: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order;
# the order here is the one that run shows them in, and the last phase (tower_outro) is inferred.
# The start slice and the slice after it (224 and 32) are served by public hosts and are not part
# of the mission script. The mission's dialogue and music sequences, its cinematics and
# checkpoints are not written.
#
#   mission_traitor_mission1.esp  phase_lower_tower_main     enter the lower tower (the start)
#   mission_traitor_mission2.esp  phase_lower_tower_elevator eliminate the vanguard, the tower elevator
#   mission_traitor_mission3.esp  phase_tower_cross          ascend the tower, cross the chasm
#   mission_traitor_mission4.esp  phase_tower_find           find the boss
#   mission_traitor_mission5.esp  phase_tower_kill           kill the boss
#   mission_traitor_mission6.esp  phase_tower_outro          the end (inferred last)
#
# The encounters are the mission's own bundles; neither has a name found, so each is a file named
# for its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The bundle served on the
# entry to slice 192 that holds only blocks and a volume (0x4c527387) is not written.

@activity_bundle("mission_traitor")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: warp_ruins is
# slice set 224, lower_tower 96 and tower 192). One run of the live capture (Xbox 360, build
# 51539; label capture) shows the party start in slice 224 and move 224, 32, 96, 192. A phase's
# region here is the slice its first objective is served in: the first phase in warp_ruins, the
# elevator and ascent phases in lower_tower and the rest in tower. The capture is of one run: it
# gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_traitor")
@start_slice("warp_ruins", "phase_lower_tower_main")
@phase("phase_lower_tower_main", "warp_ruins")
@phase("phase_lower_tower_elevator", "lower_tower")
@phase("phase_tower_cross", "lower_tower")
@phase("phase_tower_find", "tower")
@phase("phase_tower_kill", "tower")
@phase("phase_tower_outro", "tower")

mission_traitor_mission1 phase_lower_tower_main
mission_traitor_mission2 phase_lower_tower_elevator
mission_traitor_mission3 phase_tower_cross
mission_traitor_mission4 phase_tower_find
mission_traitor_mission5 phase_tower_kill
mission_traitor_mission6 phase_tower_outro

@startup()
script ss_mission_traitor():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
