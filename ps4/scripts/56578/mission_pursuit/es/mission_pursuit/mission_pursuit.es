# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pursuit\mission_pursuit.es
#
# A Kell Rising (world mission_pursuit; activity 214 and the activities that name the same world).
# The root starts nothing of its own: it declares the five phase rows of its bundle (named
# mission_pursuit: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order;
# the order here is the one that run shows the phases' objectives in, and the last phase
# (thieves_den_end) is inferred. The mission's dialogue and music sequences, its cinematics and
# checkpoints are not written.
#
#   mission_pursuit_mission1.esp  phase_baby_dock_main     pike, pool, kill the tank (the start)
#   mission_pursuit_mission2.esp  phase_dock_main          Skolas, the summit
#   mission_pursuit_mission3.esp  phase_thieves_den_main   the ledge, Skolas flees
#   mission_pursuit_mission4.esp  phase_thieves_den_boss   kill the mesa, kill the pit
#   mission_pursuit_mission5.esp  phase_thieves_den_end    the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The bundles of the slices
# that run does not visit are not used.

@activity_bundle("mission_pursuit")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: baby_dock is
# slice set 8, dock 48 and thieves_den 184). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 8 and move 8, 48, 184. A phase's region here is
# the slice its first objective is served in: the first two phases in baby_dock, the ledge phase
# in dock and the last two in thieves_den. The capture is of one run: it gives the order and the
# slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_pursuit")
@start_slice("baby_dock", "phase_baby_dock_main")
@phase("phase_baby_dock_main", "baby_dock")
@phase("phase_dock_main", "baby_dock")
@phase("phase_thieves_den_main", "dock")
@phase("phase_thieves_den_boss", "thieves_den")
@phase("phase_thieves_den_end", "thieves_den")

mission_pursuit_mission1 phase_baby_dock_main
mission_pursuit_mission2 phase_dock_main
mission_pursuit_mission3 phase_thieves_den_main
mission_pursuit_mission4 phase_thieves_den_boss
mission_pursuit_mission5 phase_thieves_den_end

@startup()
script ss_mission_pursuit():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
