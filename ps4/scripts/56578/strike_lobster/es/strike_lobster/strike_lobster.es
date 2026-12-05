# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_lobster\strike_lobster.es
#
# The Nexus (world strike_lobster; activity 558 and the weekly, nightfall and playlist strike
# activities that name the same world: 559, 560, 565, 568, 650). The root starts nothing of its
# own: it declares the five phase rows of its bundle (named strike_lobster_activity: the FNV-1 of
# that name is the bundle's group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the row names of the content export alone: there
# is no live capture of this strike. The phase rows are named for what they hold and carry no
# number, so the ORDER IS INFERRED (see the README): the dig site first, then the transition into
# engineering (the only phase whose name says it follows another, and whose location row is the
# dig site), engineering, then the ruins, which hold the boss (the ultra hydra, its guards and its
# quarantine volume), and the end phase last. The reverse reading (the ruins first) is not
# excluded by the rows. It is not Bungie's script (see the README beside the scripts). The bundle
# lists the phases in no order.
#
#   strike_lobster_mission1.esp  dig_site_phase           the dig site: waves, the carry and the pad
#   strike_lobster_mission2.esp  engineering_trans_phase  the transition into engineering
#   strike_lobster_mission3.esp  engineering_phase        engineering: the floors and the objective squads
#   strike_lobster_mission4.esp  ruins_phase              the ruins: the ledge, the relics and the boss
#   strike_lobster_mission5.esp  end_phase                the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_lobster_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: dig_site is
# slice set 40, engineering 56, vex_ruins 216). Each phase's region is the region of the location
# row it holds (dig_site for the dig site and the transition, engineering, vex_ruins); the end
# phase holds none and plays where the ruins left the party (inferred). The start is the dig site
# (40), a reading of ours: the compiler wants the start slice to be the slice of the first phase.
# The activity table's own start for this world is a stand-in (the first private slice set,
# archive, 0), which has no encounter of the strike; the start here replaces it and has not been
# checked.
@activity("strike_lobster")
@start_slice("dig_site", "dig_site_phase")
@phase("dig_site_phase", "dig_site")
@phase("engineering_trans_phase", "dig_site")
@phase("engineering_phase", "engineering")
@phase("ruins_phase", "vex_ruins")
@phase("end_phase", "vex_ruins")

strike_lobster_mission1 dig_site_phase
strike_lobster_mission2 engineering_trans_phase
strike_lobster_mission3 engineering_phase
strike_lobster_mission4 ruins_phase
strike_lobster_mission5 end_phase

@startup()
script ss_strike_lobster():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
