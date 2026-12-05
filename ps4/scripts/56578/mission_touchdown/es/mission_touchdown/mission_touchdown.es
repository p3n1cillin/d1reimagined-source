# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_touchdown\mission_touchdown.es
#
# The Dreadnaught (world mission_touchdown; activity 275 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# mission_touchdown: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the places of the first phase (phase_touchdown_cinematic_landing) and the last
# (phase_touchdown_outro) are inferred; the flow inside a phase is read from row names and is ours
# or inferred wherever it says so. It is not Bungie's script (see the README beside the scripts).
# The bundle lists the phases in no order. The mission's dialogue and music sequences, its other
# cinematics and checkpoints are not written.
#
#   mission_touchdown_mission1.esp  phase_touchdown_cinematic_landing  the landing cinematic (inferred first)
#   mission_touchdown_mission2.esp  phase_touchdown_infiltrate_shroud  goto the core, find a path
#   mission_touchdown_mission3.esp  phase_touchdown_disable_core       goto the core, disable the shroud
#   mission_touchdown_mission4.esp  phase_touchdown_goto_breech        investigate the Cabal, deploy the link
#   mission_touchdown_mission5.esp  phase_touchdown_secure_breech      eliminate the Cabal
#   mission_touchdown_mission6.esp  phase_touchdown_outro              the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and from when to when, is capture (see the README).

@activity_bundle("mission_touchdown")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: shroud is
# slice sets 128 and 129, which share one region hash, core is 72 and breech is 8). One run of the
# live capture (Xbox 360, build 51539; label capture) shows the party start in slice 129 (the
# landing cinematic) and move 129, 128, 72, 8. The first two phases play in shroud, the
# disable-core phase in core and the last three in breech. The capture is of one run: it gives the
# order and the slices, not timings, and no timing is taken from it.
@activity("mission_touchdown")
@start_slice("shroud", "phase_touchdown_cinematic_landing")
@phase("phase_touchdown_cinematic_landing", "shroud")
@phase("phase_touchdown_infiltrate_shroud", "shroud")
@phase("phase_touchdown_disable_core", "core")
@phase("phase_touchdown_goto_breech", "breech")
@phase("phase_touchdown_secure_breech", "breech")
@phase("phase_touchdown_outro", "breech")

mission_touchdown_mission1 phase_touchdown_cinematic_landing
mission_touchdown_mission2 phase_touchdown_infiltrate_shroud
mission_touchdown_mission3 phase_touchdown_disable_core
mission_touchdown_mission4 phase_touchdown_goto_breech
mission_touchdown_mission5 phase_touchdown_secure_breech
mission_touchdown_mission6 phase_touchdown_outro

@startup()
script ss_mission_touchdown():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
