# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_pug\mission_pug.es
#
# King of the Mountain (world mission_pug; activities 387 and 388 and the activities that name the
# same world). The root starts nothing of its own: it declares the seven phase rows of its bundle
# (named mission_pug: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export. There is no live capture of this world (no run of the live capture, Xbox
# 360, build 51539, exists for it): the order of its phases, objectives and slices is inferred
# from the row names (the phases' names say what each does (landing, intro to the gondola, the
# gondola, the mountain climb, the mountain top, the boss fight and the cave after the mountain is
# clear), and their rows name the one location, peak); the way to confirm it is a lab run. Every
# start slice, objective order and squad assignment here is ours or inferred.. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences and checkpoints are not written; its two cinematics are
# played by the first and the last phase (inferred from their names).
#
#   mission_pug_mission1.esp  phase_landing_cinematic      the landing cinematic (the start)
#   mission_pug_mission2.esp  phase_intro_to_gondola       go to the gondola
#   mission_pug_mission3.esp  phase_gondola                start, ride and escape the gondola
#   mission_pug_mission4.esp  phase_mountain_climb         ascend the mountain
#   mission_pug_mission5.esp  phase_mountain_top           clear the top, kill the worshippers, kill Sepiks
#   mission_pug_mission6.esp  phase_boss_fight             the boss fight
#   mission_pug_mission7.esp  phase_post_mountain_clear    the cave cinematic, the end (inferred last)
#
# The encounters: the squads of the phases are rows of the phase bundle itself and are declared by
# the phase files; the one other bundle that holds squads (0x85519f31) has no name found, so it is
# a file named for its group id. Which phase and objective a squad belongs to is ours (inferred
# from the row names; see the README). The bundle of the mission's dialogue and music sequences
# (0x67755624) is not written.

@activity_bundle("mission_pug")
# The regions are the slice sets' own (FNV-1 of the name equals the region hash: peak is slice
# sets 8, 9 and 10, which share one hash). The world's table has four slice sets (0, 8, 9 and 10)
# and every one serves the same bundles, so there is one region and the start is a reading of
# ours.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_pug")
@start_slice("peak", "phase_landing_cinematic")
@phase("phase_landing_cinematic", "peak")
@phase("phase_intro_to_gondola", "peak")
@phase("phase_gondola", "peak")
@phase("phase_mountain_climb", "peak")
@phase("phase_mountain_top", "peak")
@phase("phase_boss_fight", "peak")
@phase("phase_post_mountain_clear", "peak")

mission_pug_mission1 phase_landing_cinematic
mission_pug_mission2 phase_intro_to_gondola
mission_pug_mission3 phase_gondola
mission_pug_mission4 phase_mountain_climb
mission_pug_mission5 phase_mountain_top
mission_pug_mission6 phase_boss_fight
mission_pug_mission7 phase_post_mountain_clear

@startup()
script ss_mission_pug():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
