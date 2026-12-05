# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_turing\mission_turing.es
#
# The Promethean Code (world mission_turing; activity 277 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# mission_turing: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the phase and objective order and the slice sequence come from
# one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the flow inside a phase is read from row names and is ours or inferred wherever it
# says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the
# phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints
# are not written.
#
#   mission_turing_mission1.esp  goto_rasputin_phase                goto Rasputin's vendor (the start)
#   mission_turing_mission2.esp  goto_mind_a_phase                  goto the mind
#   mission_turing_mission3.esp  chase_echo_mind_a_phase            chase the echo, goto the checkpoint
#   mission_turing_mission4.esp  chase_echo_checkpoint_mind_a_phase goto the door charge
#   mission_turing_mission5.esp  clear_taken_mind_a_phase           clear the Taken
#   mission_turing_mission6.esp  open_door_mind_a_phase             goto the elevator, the end
#
# The encounters are the mission's own bundles; none has a name found (the candidates hashed
# against the export's group ids did not hit), so each is a file named for its group id.

@activity_bundle("mission_turing")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rasputin is
# slice set 136, crypt 40 and mind_a 128). The two public slices of the walk (sets 88 and 144)
# have no name found: slice 88 is written by its region hash. One run of the live capture (Xbox
# 360, build 51539; label capture) shows the party start in slice 88 and move 88, 144, 136, 40,
# 128. The first phase plays in the start slice; the others in mind_a (128), the slice the mission
# ends in (the goto to the mind is active in 136 and 40, and slice 128 is entered during it). The
# capture is of one run: it gives the order and the slices, not timings, and no timing is taken
# from it.
@activity("mission_turing")
@start_slice(0xE9D33EDC, "goto_rasputin_phase")
@phase("goto_rasputin_phase", 0xE9D33EDC)
@phase("goto_mind_a_phase", "mind_a")
@phase("chase_echo_mind_a_phase", "mind_a")
@phase("chase_echo_checkpoint_mind_a_phase", "mind_a")
@phase("clear_taken_mind_a_phase", "mind_a")
@phase("open_door_mind_a_phase", "mind_a")

mission_turing_mission1 goto_rasputin_phase
mission_turing_mission2 goto_mind_a_phase
mission_turing_mission3 chase_echo_mind_a_phase
mission_turing_mission4 chase_echo_checkpoint_mind_a_phase
mission_turing_mission5 clear_taken_mind_a_phase
mission_turing_mission6 open_door_mind_a_phase

@startup()
script ss_mission_turing():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
