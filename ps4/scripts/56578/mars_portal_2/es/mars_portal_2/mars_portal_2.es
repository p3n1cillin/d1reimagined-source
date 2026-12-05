# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2\mars_portal_2.es
#
# Cerberus Vae III (world mars_portal_2; activity 81 and the weekly strike
# activities that name the same world). The root starts nothing of its own: it
# declares the seven phase rows of its bundle in the order they are played, and each
# phase is the mission file beside it. Authored for this project from the row
# names of the content export and the order of a live capture's triggers; it is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in
# no order; the order below is the number in their names, checked against the
# capture (the phase rows' own triggers fire in this order).
#
#   mars_portal_2_mission1.esp  phase00_mesa_garage                the Mesa garage and the gatehouse cave
#   mars_portal_2_mission2.esp  phase01_gatehouse_outer_goto       to the outer gatehouse
#   mars_portal_2_mission3.esp  phase02_gatehouse_outer_outpost    the outpost
#   mars_portal_2_mission4.esp  phase03_gatehouse_outer_tank       the arena
#   mars_portal_2_mission5.esp  phase04_tank_goto                  to the tank
#   mars_portal_2_mission6.esp  phase05_tank_commander             the tank commander
#   mars_portal_2_mission7.esp  phase06_postgame_wrapup            the end of the strike
#
# The encounters are enc_<region>_portal2.es, each in the bundle whose group id is
# the FNV-1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("mars_portal2_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# mesa is slice set 112, gatehouse_outer 80, tank 184). The start is the mesa (112),
# as the activity table and the live capture say. Each later phase plays in the slice
# set where the capture first shows its own trigger.
@activity("mars_portal_2")
@start_slice("mesa", "phase00_mesa_garage")
@phase("phase00_mesa_garage", "mesa")
@phase("phase01_gatehouse_outer_goto", "gatehouse_outer")
@phase("phase02_gatehouse_outer_outpost", "gatehouse_outer")
@phase("phase03_gatehouse_outer_tank", "gatehouse_outer")
@phase("phase04_tank_goto", "tank")
@phase("phase05_tank_commander", "tank")
@phase("phase06_postgame_wrapup", "tank")

mars_portal_2_mission1 phase00_mesa_garage
mars_portal_2_mission2 phase01_gatehouse_outer_goto
mars_portal_2_mission3 phase02_gatehouse_outer_outpost
mars_portal_2_mission4 phase03_gatehouse_outer_tank
mars_portal_2_mission5 phase04_tank_goto
mars_portal_2_mission6 phase05_tank_commander
mars_portal_2_mission7 phase06_postgame_wrapup

@startup()
script ss_mars_portal_2():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
