# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_kingpin\strike_kingpin.es
#
# Blighted Chalice (world strike_kingpin; activity 87 and the strike activities that name the
# same world). The root starts nothing of its own: it declares the 8 phase rows of its bundle
# (named strike_kingpin: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the row
# names of the content export; it is not Bungie's script and there is no live capture of this
# strike (see the README beside the scripts). The bundle lists the phases in no order and their
# names carry no numbers: the order below is read from the phase rows' own names and from the
# names of the objectives and triggers the encounter bundles hold (README, "Phase order"), and
# is labelled inferred.
#
#   strike_kingpin_mission1.esp  goto_lowercitadel_phase  to the lower citadel, the Taken there
#   strike_kingpin_mission2.esp  goto_wisdom_phase        to the Hall of Wisdom, the Taken there
#   strike_kingpin_mission3.esp  scan_wormway_phase       the wormway's beacon and its three fights
#   strike_kingpin_mission4.esp  locked_wormway_phase     the wormway's boss, to its exit
#   strike_kingpin_mission5.esp  goto_reactor_phase       to the reactor
#   strike_kingpin_mission6.esp  outer_reactor_phase      the outer reactor
#   strike_kingpin_mission7.esp  boss_reactor_phase       the blight and the boss
#   strike_kingpin_mission8.esp  end_reactor_phase        the end of the strike
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("strike_kingpin")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes).
# launchtubes is slice set 24 (the activity table's start), wisdom 104, wormway 112 and reactor
# 72. The first phase plays in the start slice, each later one in the slice set of the place it
# works in. Open: whether the first phase should play in the start slice, as here, is not known.
@activity("strike_kingpin")
@start_slice("launchtubes", "goto_lowercitadel_phase")
@phase("goto_lowercitadel_phase", "launchtubes")
@phase("goto_wisdom_phase", "wisdom")
@phase("scan_wormway_phase", "wormway")
@phase("locked_wormway_phase", "wormway")
@phase("goto_reactor_phase", "reactor")
@phase("outer_reactor_phase", "reactor")
@phase("boss_reactor_phase", "reactor")
@phase("end_reactor_phase", "reactor")

strike_kingpin_mission1 goto_lowercitadel_phase
strike_kingpin_mission2 goto_wisdom_phase
strike_kingpin_mission3 scan_wormway_phase
strike_kingpin_mission4 locked_wormway_phase
strike_kingpin_mission5 goto_reactor_phase
strike_kingpin_mission6 outer_reactor_phase
strike_kingpin_mission7 boss_reactor_phase
strike_kingpin_mission8 end_reactor_phase

@startup()
script ss_strike_kingpin():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
