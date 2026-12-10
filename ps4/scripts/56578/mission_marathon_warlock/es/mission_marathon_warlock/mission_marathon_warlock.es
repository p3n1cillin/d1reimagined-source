# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_warlock\mission_marathon_warlock.es
#
# Bottle the Arc (world mission_marathon_warlock; activity 249). The root starts nothing of its
# own: it declares the four phase rows of its bundle (0x9b7e4984; no name was found for it, so the
# bundle is named by its group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the rows of the content export. There is one live
# capture of this world (Xbox 360, build 51539); it backs only the world's identity and its start
# slice. No objective timeline was taken from it: the order of the phases, objectives and slices
# is inferred from the row names (the phase rows are numbered 01 to 03 (cleanse, attune and
# unleash the arc) and the cinematic phase is numbered 02a, so it follows 02); the way to confirm
# it is a lab run. Every objective order and squad assignment here is ours or inferred.. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences and checkpoints are not written.
#
#   mission_marathon_warlock_mission1.esp  cleanse_arc_01_phase             cleanse the arc: three meditations (the start)
#   mission_marathon_warlock_mission2.esp  attune_arc_02_phase              attune the arc: the three encounters
#   mission_marathon_warlock_mission3.esp  attune_arc_cinematic_02a_phase   the arc is lit (cinematic)
#   mission_marathon_warlock_mission4.esp  unleash_arc_03_phase             unleash the arc, the end (inferred last)
#
# The encounters are the mission's own bundles (slice set 0; slice set 1 serves the phase bundle
# only); no name was found for any, so each is a file named for its group id. Which phase and
# objective a squad belongs to is ours (inferred from the row names; see the README). The ambient
# lightning effect objects and the music sequence of the phase bundle are not written.

@activity_bundle(0x9b7e4984)
# The world's two slice sets, 0 and 1, share one region hash (0xB5B5F1FE; no name was found for
# it, so the script writes the hash). The live capture (Xbox 360, build 51539) shows the party
# start in slice 1, which serves the phase bundle only; the world's table starts in slice 0, which
# serves the encounter bundles as well. Both have the one region, so every phase is in it and the
# difference does not change the script (the world table is not changed here, see the README).
# slices: one region for both slice sets of the world; the live capture (Xbox 360, build 51539) shows slice 1 as the start; test targets, not constants
@activity("mission_marathon_warlock")
@start_slice(0xB5B5F1FE, "cleanse_arc_01_phase")
@phase("cleanse_arc_01_phase", 0xB5B5F1FE)
@phase("attune_arc_02_phase", 0xB5B5F1FE)
@phase("attune_arc_cinematic_02a_phase", 0xB5B5F1FE)
@phase("unleash_arc_03_phase", 0xB5B5F1FE)

mission_marathon_warlock_mission1 cleanse_arc_01_phase
mission_marathon_warlock_mission2 attune_arc_02_phase
mission_marathon_warlock_mission3 attune_arc_cinematic_02a_phase
mission_marathon_warlock_mission4 unleash_arc_03_phase

@startup()
script ss_mission_marathon_warlock():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
