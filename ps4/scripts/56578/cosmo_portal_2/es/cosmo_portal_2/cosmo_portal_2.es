# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\cosmo_portal_2\cosmo_portal_2.es
#
# The Will of Crota (world cosmo_portal_2; activity 79 and the weekly strike
# activities that name the same world). The root starts nothing of its own: it
# declares the eight phase rows of its bundle in the order they are played, and
# each phase is the mission file beside it. Authored for this project from the
# row names of the content export and the order of a live capture's triggers; it
# is not Bungie's script (see the
# README beside the scripts). The bundle lists the phases in no order; the
# order below is the number in their names, checked against the capture (the
# phase rows' own triggers fire in this order).
#
#   cosmo_portal_2_mission1.esp  phase00  the walk from the Dry Sea to Dome C
#   cosmo_portal_2_mission2.esp  phase01  the Fallen on the Dome C ground floor
#   cosmo_portal_2_mission3.esp  phase02  the majors
#   cosmo_portal_2_mission4.esp  phase03  the array and the drop squads
#   cosmo_portal_2_mission5.esp  phase04  the last squads and the Hive in the dome
#   cosmo_portal_2_mission6.esp  phase05  the Hive dome and its hillside
#   cosmo_portal_2_mission7.esp  phase06  the witch and her boss fight
#   cosmo_portal_2_mission8.esp  phase07  the end of the strike
#
# The encounters are enc_<region>_portal2.es, each in the bundle whose group id
# is the FNV-1 of its own file name (the export's bundle names were recovered
# that way).

@activity_bundle("cosmo_portal2_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region
# hashes: dry_sea is slice set 88, dome_c 72, dome_hive 80). The start is the
# Dry Sea (88), as the activity table and the live capture say.
@activity("cosmo_portal_2")
@start_slice("dry_sea", "phase00")
@phase("phase00", "dry_sea")
@phase("phase01", "dome_c")
@phase("phase02", "dome_c")
@phase("phase03", "dome_c")
@phase("phase04", "dome_c")
@phase("phase05", "dome_hive")
@phase("phase06", "dome_hive")
@phase("phase07", "dome_hive")

cosmo_portal_2_mission1 phase00
cosmo_portal_2_mission2 phase01
cosmo_portal_2_mission3 phase02
cosmo_portal_2_mission4 phase03
cosmo_portal_2_mission5 phase04
cosmo_portal_2_mission6 phase05
cosmo_portal_2_mission7 phase06
cosmo_portal_2_mission8 phase07

@startup()
script ss_cosmo_portal_2():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
