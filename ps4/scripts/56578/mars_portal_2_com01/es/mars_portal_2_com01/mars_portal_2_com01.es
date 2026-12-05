# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2_com01\mars_portal_2_com01.es
#
# Cerberus Vae III, the Taken King's rework (world mars_portal_2_com01; activity 76 and
# the playlist and Nightfall activities that name the same world). The root starts
# nothing of its own: it declares the seven phase rows of its bundle (the row names
# carry a _com01 suffix) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the row names of the content export;
# structure and flow are our own mars_portal_2 script's; it is not Bungie's script
# (see the README beside the scripts). There is no live capture for this world: the
# bundle lists the phases in no order and the order below is the number in their
# names (inferred, from names only).
#
#   mars_portal_2_com01_mission1.esp  phase00_mesa_garage_com01                the Mesa garage and the gatehouse cave
#   mars_portal_2_com01_mission2.esp  phase01_gatehouse_outer_goto_com01       to the outer gatehouse
#   mars_portal_2_com01_mission3.esp  phase02_gatehouse_outer_outpost_com01    the outpost
#   mars_portal_2_com01_mission4.esp  phase03_gatehouse_outer_tank_com01       the arena
#   mars_portal_2_com01_mission5.esp  phase04_tank_goto_com01                  to the tank
#   mars_portal_2_com01_mission6.esp  phase05_tank_commander_com01             the tank commander
#   mars_portal_2_com01_mission7.esp  phase06_postgame_wrapup_com01            the end of the strike
#
# The encounters are enc_<region>_portal2_com01.es, each in the bundle whose group id is
# the FNV-1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("mars_portal2_activity_com01")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# mesa is slice set 112, gatehouse_outer 80, tank 184). The start is the mesa (112),
# by the base world's reading (inferred: the activity table gives this world a stand-in start).
# Each later phase plays in the region the base world's reading gives it (inferred).
@activity("mars_portal_2_com01")
@start_slice("mesa", "phase00_mesa_garage_com01")
@phase("phase00_mesa_garage_com01", "mesa")
@phase("phase01_gatehouse_outer_goto_com01", "gatehouse_outer")
@phase("phase02_gatehouse_outer_outpost_com01", "gatehouse_outer")
@phase("phase03_gatehouse_outer_tank_com01", "gatehouse_outer")
@phase("phase04_tank_goto_com01", "tank")
@phase("phase05_tank_commander_com01", "tank")
@phase("phase06_postgame_wrapup_com01", "tank")

mars_portal_2_com01_mission1 phase00_mesa_garage_com01
mars_portal_2_com01_mission2 phase01_gatehouse_outer_goto_com01
mars_portal_2_com01_mission3 phase02_gatehouse_outer_outpost_com01
mars_portal_2_com01_mission4 phase03_gatehouse_outer_tank_com01
mars_portal_2_com01_mission5 phase04_tank_goto_com01
mars_portal_2_com01_mission6 phase05_tank_commander_com01
mars_portal_2_com01_mission7 phase06_postgame_wrapup_com01

@startup()
script ss_mars_portal_2_com01():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
