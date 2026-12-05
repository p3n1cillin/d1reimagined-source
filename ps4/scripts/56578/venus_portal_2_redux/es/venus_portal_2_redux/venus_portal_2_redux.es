# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2_redux\venus_portal_2_redux.es
#
# Winter's Run, the Taken King's rework (world venus_portal_2_redux; activity 88 and the
# playlist and Nightfall activities that name the same world). The root starts
# nothing of its own: it declares the eight phase rows of its bundle (named
# venus_portal_2_redux: the FNV-1 of that name is the bundle's group id; the row names
# carry a _redux suffix) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the row names of the content export;
# structure and flow are our own venus_portal_2 script's; it is not Bungie's script
# (see the README beside the scripts). There is no live capture for this world: the
# bundle lists the phases in no order and the order below is the base world's
# reading of the same names (inferred, from names only).
#
#   venus_portal_2_redux_mission1.esp  phase_thieves_den_goto_redux        to the Thieves' Den
#   venus_portal_2_redux_mission2.esp  phase_dock_goto_redux               through the den to the dock
#   venus_portal_2_redux_mission3.esp  phase_dock_objective1_redux         clear the dock
#   venus_portal_2_redux_mission4.esp  phase_dock_defend_redux             open the door, defend the Ghost
#   venus_portal_2_redux_mission5.esp  phase_technogod_goto_redux          to the Technogod
#   venus_portal_2_redux_mission6.esp  phase_technogod_objective_redux     kill the Fallen, then the Taken
#   venus_portal_2_redux_mission7.esp  phase_technogod_boss_redux          summon and kill the Archon, then the Taken one
#   venus_portal_2_redux_mission8.esp  phase_technogod_outro_redux         the end of the strike
#
# The encounters are enc_<region>_portal2_redux.es, each in the bundle whose group id is
# the FNV-1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("venus_portal_2_redux")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# baby_shat is slice set 24, dock 48, technogod 176). The start is baby_shat (24), by
# the base world's reading (inferred: the activity table gives this world a stand-in start); the first phase plays there. Each later
# phase plays in the region the base world's reading gives it (for
# the "goto" phases, the place they go to).
@activity("venus_portal_2_redux")
@start_slice("baby_shat", "phase_thieves_den_goto_redux")
@phase("phase_thieves_den_goto_redux", "baby_shat")
@phase("phase_dock_goto_redux", "dock")
@phase("phase_dock_objective1_redux", "dock")
@phase("phase_dock_defend_redux", "dock")
@phase("phase_technogod_goto_redux", "technogod")
@phase("phase_technogod_objective_redux", "technogod")
@phase("phase_technogod_boss_redux", "technogod")
@phase("phase_technogod_outro_redux", "technogod")

venus_portal_2_redux_mission1 phase_thieves_den_goto_redux
venus_portal_2_redux_mission2 phase_dock_goto_redux
venus_portal_2_redux_mission3 phase_dock_objective1_redux
venus_portal_2_redux_mission4 phase_dock_defend_redux
venus_portal_2_redux_mission5 phase_technogod_goto_redux
venus_portal_2_redux_mission6 phase_technogod_objective_redux
venus_portal_2_redux_mission7 phase_technogod_boss_redux
venus_portal_2_redux_mission8 phase_technogod_outro_redux

@startup()
script ss_venus_portal_2_redux():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
