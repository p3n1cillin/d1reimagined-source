# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_scissors\quest_scissors.es
#
# A Ranger Lost (world quest_scissors; activity 265). The root starts nothing of its own: it
# declares the five phase rows of its bundle (named quest_scissors: the FNV-1 of that name is the
# bundle's group id) in the order they are played, and each phase is the mission file beside it.
# Authored for this project from the rows of the content export. There is no live capture of this
# world (no run of the live capture, Xbox 360, build 51539, exists for it): the order of its
# phases, objectives and slices is inferred from the row names (the phase rows are opening_cri,
# northerntides_goto, northerntides_track, northerntides_kill and northerntides_gate, and their
# objectives are named goto, tvo, kill and ghost; the order is ours, read from the names (the
# export's row order is kill, goto, track, gate, opening, and its objective rows are kill, ghost,
# tvo, goto)); the way to confirm it is a lab run. Every start slice, objective order and squad
# assignment here is ours or inferred.. It is not Bungie's script (see the README beside the
# scripts). The bundle lists the phases in no order. There is no end phase row: the last phase
# completes the activity. The mission's dialogue and music sequences and checkpoints are not
# written.
#
#   quest_scissors_mission1.esp  phase_opening_cri              the opening cinematic (the start)
#   quest_scissors_mission2.esp  phase_northerntides_goto       go to the Northern Tides
#   quest_scissors_mission3.esp  phase_northerntides_track      track (a trigger volume objective)
#   quest_scissors_mission4.esp  phase_northerntides_kill       kill the Vex
#   quest_scissors_mission5.esp  phase_northerntides_gate       the Ghost at the gate, the end (inferred last)
#
# The encounter is the mission's own bundle (0xe33925e9, served in slice set 104; no other world
# serves it); no name was found for it, so it is a file named for its group id. Which phase and
# objective a squad belongs to is ours (inferred from the row names; see the README). The
# mission's second bundle (0x0c9a43ed), the dialogue and music, and the bundles the world's other
# slice sets serve are not written.

@activity_bundle("quest_scissors")
# The regions are the slice sets' own (FNV-1 of the name equals the region hash: southern_tides is
# slice sets 168 and 169 and northern_tides 104). The world has 28 slice sets: the others are
# served by none of the phases and are not written. The first phase starts in southern_tides, the
# region of slice set 169, whose state hash is the FNV-1 of phase_opening_cri (inferred: a state
# belongs to the mission phase it is named for); the world table's start (slice set 0, a stand-in)
# is not changed here, see the README.
# slices: inferred from the row names and the slice state hashes (no capture); test targets, not constants
@activity("quest_scissors")
@start_slice("southern_tides", "phase_opening_cri")
@phase("phase_opening_cri", "southern_tides")
@phase("phase_northerntides_goto", "northern_tides")
@phase("phase_northerntides_track", "northern_tides")
@phase("phase_northerntides_kill", "northern_tides")
@phase("phase_northerntides_gate", "northern_tides")

quest_scissors_mission1 phase_opening_cri
quest_scissors_mission2 phase_northerntides_goto
quest_scissors_mission3 phase_northerntides_track
quest_scissors_mission4 phase_northerntides_kill
quest_scissors_mission5 phase_northerntides_gate

@startup()
script ss_quest_scissors():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
