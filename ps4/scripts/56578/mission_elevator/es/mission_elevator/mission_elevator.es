# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_elevator\mission_elevator.es
#
# Cayde's Stash (world mission_elevator; activity 241 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# mission_elevator: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order;
# the order here is the one that run shows them in. In that run the credits cinematic (activity
# 229) follows as a separate activity and is not part of this script. The mission's dialogue and
# music sequences, its cinematics and checkpoints are not written.
#
#   mission_elevator_mission1.esp  goto_ship_phase      go to the ship (the start)
#   mission_elevator_mission2.esp  gantry_ball_phase    the ball, the bridge, the gantry
#   mission_elevator_mission3.esp  climb_ball_phase     climb to the boss
#   mission_elevator_mission4.esp  boss_ball_phase      kill the boss
#   mission_elevator_mission5.esp  get_item_ball_phase  take the stash (the end)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The bundles of the slices
# that run does not visit are not used.

@activity_bundle("mission_elevator")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: blast is slice
# set 16, ship 168 and ball 8). One run of the live capture (Xbox 360, build 51539; label capture)
# shows the party start in slice 16 and move 16, 168, 8. A phase's region here is the slice its
# first objective is served in: the first two phases in blast and the rest in ball. The capture is
# of one run: it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_elevator")
@start_slice("blast", "goto_ship_phase")
@phase("goto_ship_phase", "blast")
@phase("gantry_ball_phase", "blast")
@phase("climb_ball_phase", "ball")
@phase("boss_ball_phase", "ball")
@phase("get_item_ball_phase", "ball")

mission_elevator_mission1 goto_ship_phase
mission_elevator_mission2 gantry_ball_phase
mission_elevator_mission3 climb_ball_phase
mission_elevator_mission4 boss_ball_phase
mission_elevator_mission5 get_item_ball_phase

@startup()
script ss_mission_elevator():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
