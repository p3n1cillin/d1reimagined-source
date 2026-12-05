# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_turtle_dlc03\strike_turtle_dlc03.es
#
# The Abomination Heist (world strike_turtle_dlc03; activity 92 and the weekly, nightfall and
# playlist strike activities that name the same world). The root starts nothing of its own: it
# declares the six phase rows it plays of its bundle (named strike_turtle_dlc03: the FNV-1 of that
# name is the bundle's group id) in the order they are played, and each phase is the mission file
# beside it. Authored for this project from the row names of the content export alone: there is no
# live capture of this strike. The order is the number in the phase rows' names (phase00 to
# phase05) and is checked against the names of what each phase holds (the upper citadel entrance
# in phase00, the lower citadel in phase02, the wormway from phase03 on); which region each plays
# in is read the same way and is ours or inferred wherever it says so, never captured. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order and
# also holds phase00_dark, a second copy of phase00's rows that is not played here (see the
# README).
#
#   strike_turtle_dlc03_mission1.esp  phase00  to the upper citadel's entrance and its door
#   strike_turtle_dlc03_mission2.esp  phase01  survive the three waves, kill the reinforcements
#   strike_turtle_dlc03_mission3.esp  phase02  the lower citadel
#   strike_turtle_dlc03_mission4.esp  phase03  into the wormway and through the hall
#   strike_turtle_dlc03_mission5.esp  phase04  the ogre
#   strike_turtle_dlc03_mission6.esp  phase05  the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_turtle_dlc03")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: launchtubes is
# slice set 24, uppercitadel 96, lowercitadel 40, wormway 112). The start is the launch tubes
# (24), which the activity table names as a stand-in (the first private slice set); the first
# phase begins there and its objectives go to the upper citadel's entrance. The launch tubes' own
# encounter bundle (0x43f9e8c3, a gate, a court and tube squads, no name found for it) is not
# scripted.
@activity("strike_turtle_dlc03")
@start_slice("launchtubes", "phase00")
@phase("phase00", "launchtubes")
@phase("phase01", "uppercitadel")
@phase("phase02", "lowercitadel")
@phase("phase03", "wormway")
@phase("phase04", "wormway")
@phase("phase05", "wormway")

strike_turtle_dlc03_mission1 phase00
strike_turtle_dlc03_mission2 phase01
strike_turtle_dlc03_mission3 phase02
strike_turtle_dlc03_mission4 phase03
strike_turtle_dlc03_mission5 phase04
strike_turtle_dlc03_mission6 phase05

@startup()
script ss_strike_turtle_dlc03():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
