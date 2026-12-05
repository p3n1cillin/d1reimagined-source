# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2\venus_portal_2.es
#
# Winter's Run (world venus_portal_2; activity 86 and the weekly strike activities
# that name the same world). The root starts nothing of its own: it declares the
# eight phase rows of its bundle (named portal_2_activity: the FNV-1 of that name is
# the bundle's group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the row names of the content
# export and the order of a live capture's triggers; it is not Bungie's script (see
# the README beside the scripts). The bundle lists the phases in no order; the order
# below is read from the capture (the phase rows' own triggers fire in this order:
# the Thieves' Den volume at 184 s, the dock volume at 326 s, the Technogod volume at
# 993 s).
#
#   venus_portal_2_mission1.esp  phase_thieves_den_goto        to the Thieves' Den
#   venus_portal_2_mission2.esp  phase_dock_goto               through the den to the dock
#   venus_portal_2_mission3.esp  phase_dock_objective01        clear the dock
#   venus_portal_2_mission4.esp  phase_dock_defend             open the door, defend the Ghost
#   venus_portal_2_mission5.esp  phase_technogod_goto          to the Technogod
#   venus_portal_2_mission6.esp  phase_technogod_objective02   kill the Fallen
#   venus_portal_2_mission7.esp  phase_technogod_boss          summon and kill the Archon
#   venus_portal_2_mission8.esp  phase_technogod_outro         the end of the strike
#
# The encounters are enc_<region>_portal2.es, each in the bundle whose group id is
# the FNV-1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("portal_2_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# baby_shat is slice set 24, dock 48, technogod 176). The start is baby_shat (24), as
# the activity table and the live capture say; the first phase plays there. Each later
# phase plays in the slice set where the capture first shows its own trigger (for
# the "goto" phases, the place they go to).
@activity("venus_portal_2")
@start_slice("baby_shat", "phase_thieves_den_goto")
@phase("phase_thieves_den_goto", "baby_shat")
@phase("phase_dock_goto", "dock")
@phase("phase_dock_objective01", "dock")
@phase("phase_dock_defend", "dock")
@phase("phase_technogod_goto", "technogod")
@phase("phase_technogod_objective02", "technogod")
@phase("phase_technogod_boss", "technogod")
@phase("phase_technogod_outro", "technogod")

venus_portal_2_mission1 phase_thieves_den_goto
venus_portal_2_mission2 phase_dock_goto
venus_portal_2_mission3 phase_dock_objective01
venus_portal_2_mission4 phase_dock_defend
venus_portal_2_mission5 phase_technogod_goto
venus_portal_2_mission6 phase_technogod_objective02
venus_portal_2_mission7 phase_technogod_boss
venus_portal_2_mission8 phase_technogod_outro

@startup()
script ss_venus_portal_2():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
