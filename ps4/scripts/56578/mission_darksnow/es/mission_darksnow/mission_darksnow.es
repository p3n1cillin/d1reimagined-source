# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_darksnow\mission_darksnow.es
#
# The Coming War (world mission_darksnow; activity 235 and the activities that name the same
# world). The root starts nothing of its own: it declares the seven phase rows of its bundle
# (0xc07cc82c; no name was found for it, so the bundle is named by its group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the outro phase (outro_cine_airfield_phase) is inferred; the flow inside
# a phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its other cinematics and checkpoints are not written.
#
#   mission_darksnow_mission1.esp  intro_cine_stronghold_phase    the opening cinematic (the start)
#   mission_darksnow_mission2.esp  kill_cabal_stronghold_phase    enter the base (the stronghold)
#   mission_darksnow_mission3.esp  enter_base_phase               investigate the base
#   mission_darksnow_mission4.esp  taken_reveal_base_phase        the reveal, kill the Taken
#   mission_darksnow_mission5.esp  goto_airfield_phase            go to the airfield
#   mission_darksnow_mission6.esp  exfil_airfield_phase           exfil from the airfield
#   mission_darksnow_mission7.esp  outro_cine_airfield_phase      the outro cinematic (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The dialogue and music
# bundle (0x1702136e) is not written.

@activity_bundle(0xc07cc82c)
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: airfield is
# slice sets 0 and 1, which share one hash, base slice set 8, and stronghold slice sets 24 and 25,
# which share another). One run of the live capture (Xbox 360, build 51539; label capture) shows
# the party start in slice 25 (the activity table's start) and move 25, 24, 8, 0 and then, once
# the activity is complete, 1. A phase's region here is the slice its first objective is served
# in: the opening cinematic plays in slice 25 before the first objective, the first two objectives
# are served in 24 and 25, the reveal and the way to the airfield are served in 8, and the exfil
# in 0. The capture is of one run: it gives the order and the slices, not timings, and no timing
# is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_darksnow")
@start_slice("stronghold", "intro_cine_stronghold_phase")
@phase("intro_cine_stronghold_phase", "stronghold")
@phase("kill_cabal_stronghold_phase", "stronghold")
@phase("enter_base_phase", "stronghold")
@phase("taken_reveal_base_phase", "base")
@phase("goto_airfield_phase", "base")
@phase("exfil_airfield_phase", "airfield")
@phase("outro_cine_airfield_phase", "airfield")

mission_darksnow_mission1 intro_cine_stronghold_phase
mission_darksnow_mission2 kill_cabal_stronghold_phase
mission_darksnow_mission3 enter_base_phase
mission_darksnow_mission4 taken_reveal_base_phase
mission_darksnow_mission5 goto_airfield_phase
mission_darksnow_mission6 exfil_airfield_phase
mission_darksnow_mission7 outro_cine_airfield_phase

@startup()
script ss_mission_darksnow():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
