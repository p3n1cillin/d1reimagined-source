# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_starfish\strike_starfish.es
#
# Sepiks Perfected (world strike_starfish; activity 91 and the weekly, nightfall and playlist
# strike activities that name the same world). The root starts nothing of its own: it declares the
# eight phase rows of its bundle (named strike_starfish: the FNV-1 of that name is the bundle's
# group id) in the order they are played, and each phase is the mission file beside it. Authored
# for this project from the row names of the content export alone: there is no live capture of
# this strike. The order is the number in the phase rows' names (phase00 to phase07); which region
# and encounter each phase plays in is read from the names of the volumes, triggers and objectives
# its rows carry (a refinery trigger sits in the refinery's phase, the ship entry volume ends the
# phase before the ship, and so on) and is ours or inferred wherever it says so, never captured.
# It is not Bungie's script (see the README beside the scripts). The bundle lists the phases in no
# order.
#
#   strike_starfish_mission1.esp  phase00  from the rocket yard to the blast furnace
#   strike_starfish_mission2.esp  phase01  the refinery: the trash and the playfight
#   strike_starfish_mission3.esp  phase02  repel the Fallen at the alarm
#   strike_starfish_mission4.esp  phase03  to the blast furnace
#   strike_starfish_mission5.esp  phase04  eliminate the Fallen at the blast furnace
#   strike_starfish_mission6.esp  phase05  the ship's entrance and its guards
#   strike_starfish_mission7.esp  phase06  the boss
#   strike_starfish_mission8.esp  phase07  the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_starfish")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: rocketyard is
# slice set 112, refinery 104, blast 0, ship 120). The activity table's start for this strike is a
# stand-in (the first private slice set, blast); the start here is a reading of ours: the compiler
# wants the start slice to be the slice of the first phase, and the first phase's objective
# (phase00, "rocketyard_to_blast") goes from the rocket yard to the blast furnace. Which of the
# later phases plays in the refinery, the blast furnace or the ship is inferred from the names
# (see the README).
@activity("strike_starfish")
@start_slice("rocketyard", "phase00")
@phase("phase00", "rocketyard")
@phase("phase01", "refinery")
@phase("phase02", "refinery")
@phase("phase03", "blast")
@phase("phase04", "blast")
@phase("phase05", "ship")
@phase("phase06", "ship")
@phase("phase07", "ship")

strike_starfish_mission1 phase00
strike_starfish_mission2 phase01
strike_starfish_mission3 phase02
strike_starfish_mission4 phase03
strike_starfish_mission5 phase04
strike_starfish_mission6 phase05
strike_starfish_mission7 phase06
strike_starfish_mission8 phase07

@startup()
script ss_strike_starfish():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
