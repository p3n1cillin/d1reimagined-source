# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_omen\mission_omen.es
#
# Enemy of My Enemy (world mission_omen; activity 254 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# mission_omen: the FNV-1 of that name is the bundle's group id) in the order they are played, and
# each phase is the mission file beside it. Authored for this project from the rows of the content
# export; the start slice, the objective order and the slice sequence come from one run of the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture); the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   mission_omen_mission1.esp  goto_hold_phase                weaken the Cabal, enter the ship (the start)
#   mission_omen_mission2.esp  use_hold_computer_phase        use the computer in the hold
#   mission_omen_mission3.esp  goto_wall_phase                goto the wall
#   mission_omen_mission4.esp  activate_rupture_phase         scout the wall and the rupture, scan the statues
#   mission_omen_mission5.esp  contain_rupture_phase          approach, contain, enter the rupture
#   mission_omen_mission6.esp  kill_gatekeeper_phase          defeat the gatekeeper, the end
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The sequence bundle
# (0x9368148a) is not written.

@activity_bundle("mission_omen")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: hold is slice
# set 96 and wall slice set 152; the start slice, 8, is a slice whose name was not found, so the
# script writes its region hash 0x2C0A62EE). One run of the live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 8 and move 8, 96, 152. A phase's region here is
# the slice its first objective is served in: the hold phases in the start slice, the walk to the
# wall in 96 and the rest in 152. The capture is of one run: it gives the order and the slices,
# not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_omen")
@start_slice(0x2C0A62EE, "goto_hold_phase")
@phase("goto_hold_phase", 0x2C0A62EE)
@phase("use_hold_computer_phase", 0x2C0A62EE)
@phase("goto_wall_phase", "hold")
@phase("activate_rupture_phase", "wall")
@phase("contain_rupture_phase", "wall")
@phase("kill_gatekeeper_phase", "wall")

mission_omen_mission1 goto_hold_phase
mission_omen_mission2 use_hold_computer_phase
mission_omen_mission3 goto_wall_phase
mission_omen_mission4 activate_rupture_phase
mission_omen_mission5 contain_rupture_phase
mission_omen_mission6 kill_gatekeeper_phase

@startup()
script ss_mission_omen():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
