# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_lobster\strike_lobster.es
#
# The Nexus (world strike_lobster; activity 558 and the weekly, nightfall and playlist strike
# activities that name the same world: 559, 560, 565, 568, 650). The root starts nothing of its
# own: it declares the five phase rows of its bundle (named strike_lobster_activity: the FNV-1 of
# that name is the bundle's group id) in the order they are played, and each phase is the mission
# file beside it. Authored for this project from the rows of the content export. The phase rows
# are named for what they hold and carry no number. The order, the start slice and the slices come
# from the live capture (Xbox 360, build 51539) of the ORIGINAL world of this strike,
# venus_portal_1, not of this world, applied by analogy (the world's slice table and the five
# phase names are the same): engineering, the walk from engineering to the dig site
# (engineering_trans_phase), the dig site, the ruins and the end phase last; the Taken King rework
# may differ. The flow inside a phase is read from row names and is ours. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order.
#
#   strike_lobster_mission1.esp  engineering_phase        engineering: the floors and the objective squads
#   strike_lobster_mission2.esp  engineering_trans_phase  the transition into engineering
#   strike_lobster_mission3.esp  dig_site_phase           the dig site: waves, the carry and the pad
#   strike_lobster_mission4.esp  ruins_phase              the ruins: the ledge, the relics and the boss
#   strike_lobster_mission5.esp  end_phase                the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_lobster_activity")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: dig_site is
# slice set 40, engineering 56, vex_ruins 216; the public slice set 120 has no name found and is
# written as its region hash). The live capture of the original world (venus_portal_1, Xbox 360,
# build 51539; label: capture of the original world, applied by analogy) starts in the public
# slice set 120 and moves 120, 56, 40, 216. The first phase plays in the start slice (its goto is
# active in 120 and ends in engineering); the transition plays in engineering, the dig site phase
# in the dig site, the ruins and the end phase in the ruins: which phase sits in which slice is
# inferred from that sequence. The activity table's own start for this world is a stand-in (the
# first private slice set, archive, 0).
@activity("strike_lobster")
@start_slice(0x1AD5E415, "engineering_phase")
@phase("engineering_phase", 0x1AD5E415)
@phase("engineering_trans_phase", "engineering")
@phase("dig_site_phase", "dig_site")
@phase("ruins_phase", "vex_ruins")
@phase("end_phase", "vex_ruins")

strike_lobster_mission1 engineering_phase
strike_lobster_mission2 engineering_trans_phase
strike_lobster_mission3 dig_site_phase
strike_lobster_mission4 ruins_phase
strike_lobster_mission5 end_phase

@startup()
script ss_strike_lobster():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
