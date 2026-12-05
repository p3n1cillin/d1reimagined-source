# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_kingpin\strike_kingpin.es
#
# Blighted Chalice (world strike_kingpin; activity 87 and the strike activities that name the
# same world). The root starts nothing of its own: it declares the 8 phase rows of its bundle
# (named strike_kingpin: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the row
# names of the content export; it is not Bungie's script (see the README beside the scripts).
# The bundle lists the phases in no order and their names carry no numbers: the order, the start
# slice and the slice of each phase come from the live capture (Xbox 360, build 51539) of this
# same world (label capture; README, "Phase order"), read for the objectives it shows going
# active and the slices the party moves through; the flow inside a phase is read from row names
# and is ours.
#
#   strike_kingpin_mission1.esp  locked_wormway_phase     the wormway's boss, to its exit
#   strike_kingpin_mission2.esp  scan_wormway_phase       the wormway's beacon and its three fights
#   strike_kingpin_mission3.esp  goto_lowercitadel_phase  to the lower citadel, the Taken there
#   strike_kingpin_mission4.esp  goto_wisdom_phase        to the Hall of Wisdom, the Taken there
#   strike_kingpin_mission5.esp  goto_reactor_phase       to the reactor
#   strike_kingpin_mission6.esp  outer_reactor_phase      the outer reactor
#   strike_kingpin_mission7.esp  boss_reactor_phase       the blight and the boss
#   strike_kingpin_mission8.esp  end_reactor_phase        the end of the strike
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("strike_kingpin")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes; a public slice set whose name was not found is written as its region hash).
# The order, the start and the slices are capture (Xbox 360, build 51539, this same world; one
# run), except the order of the two wormway phases: the party starts in the wormway (slice set
# 112, a private slice set with no public host) and moves 112, 40 (lowercitadel), 104 (wisdom),
# 72 (reactor); slice set 24, the launch tubes, is not visited. Earlier versions of this folder
# started in the launch tubes with the wormway in the middle, from row names. In the wormway the
# only objective seen going active is pf_obj_goto_wormway_exit (locked_wormway_phase), so that
# phase is placed first and scan_wormway_phase second: that order is inferred, the capture does
# not settle it. Each phase plays in the slice its capture shows it in.
@activity("strike_kingpin")
@start_slice("wormway", "locked_wormway_phase")
@phase("locked_wormway_phase", "wormway")
@phase("scan_wormway_phase", "wormway")
@phase("goto_lowercitadel_phase", "lowercitadel")
@phase("goto_wisdom_phase", "wisdom")
@phase("goto_reactor_phase", "reactor")
@phase("outer_reactor_phase", "reactor")
@phase("boss_reactor_phase", "reactor")
@phase("end_reactor_phase", "reactor")

strike_kingpin_mission1 locked_wormway_phase
strike_kingpin_mission2 scan_wormway_phase
strike_kingpin_mission3 goto_lowercitadel_phase
strike_kingpin_mission4 goto_wisdom_phase
strike_kingpin_mission5 goto_reactor_phase
strike_kingpin_mission6 outer_reactor_phase
strike_kingpin_mission7 boss_reactor_phase
strike_kingpin_mission8 end_reactor_phase

@startup()
script ss_strike_kingpin():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
