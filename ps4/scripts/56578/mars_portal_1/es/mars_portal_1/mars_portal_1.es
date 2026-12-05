# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_1\mars_portal_1.es
#
# Dust Palace (world mars_portal_1; activity 80 and the weekly strike activities
# that name the same world). The root starts nothing of its own: it declares the
# nine phase rows of its bundle in the order they are played, and each phase is the
# mission file beside it. Authored for this project from the row names of the
# content export and the order of a live capture's triggers; it is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no
# order; the order below is the number in their names, checked against the capture
# (the phase rows' own triggers fire in this order).
#
#   mars_portal_1_mission1.esp  phase00  the way into the atrium
#   mars_portal_1_mission2.esp  phase01  the first atrium fight and the first door
#   mars_portal_1_mission3.esp  phase02  to the second door
#   mars_portal_1_mission4.esp  phase03  the second atrium fight and the second door
#   mars_portal_1_mission5.esp  phase04  the penthouse door
#   mars_portal_1_mission6.esp  phase05  the penthouse
#   mars_portal_1_mission7.esp  phase06  the courtyard entrance and the last door
#   mars_portal_1_mission8.esp  phase07  the courtyard
#   mars_portal_1_mission9.esp  phase08  the end of the palace
#
# The encounters are enc_<region>_portal1.es, each in the bundle whose group id is
# the FNV-1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("mars_portal1_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# downtown is slice set 48, penthouse 136, courtyard 40). The start is downtown (48),
# as the activity table and the live capture say.
@activity("mars_portal_1")
@start_slice("downtown", "phase00")
@phase("phase00", "downtown")
@phase("phase01", "downtown")
@phase("phase02", "downtown")
@phase("phase03", "downtown")
@phase("phase04", "penthouse")
@phase("phase05", "penthouse")
@phase("phase06", "courtyard")
@phase("phase07", "courtyard")
@phase("phase08", "courtyard")

mars_portal_1_mission1 phase00
mars_portal_1_mission2 phase01
mars_portal_1_mission3 phase02
mars_portal_1_mission4 phase03
mars_portal_1_mission5 phase04
mars_portal_1_mission6 phase05
mars_portal_1_mission7 phase06
mars_portal_1_mission8 phase07
mars_portal_1_mission9 phase08

@startup()
script ss_mars_portal_1():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
