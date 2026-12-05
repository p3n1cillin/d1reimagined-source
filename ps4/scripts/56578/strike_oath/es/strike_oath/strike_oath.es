# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oath\strike_oath.es
#
# The Wretched Eye (world strike_oath; activity 90 and the weekly, nightfall and playlist strike
# activities that name the same world). The root starts nothing of its own: it declares the eight
# phase rows of its bundle (named strike_oath: the FNV-1 of that name is the bundle's group id) in
# the order they are played, and each phase is the mission file beside it. Authored for this
# project from the row names of the content export alone: there is no live capture of this strike,
# so the order below is read from the phase rows' own names and from where the encounters sit (the
# bridge, the bunker and the silo are the three encounter bundles, in that order of the names the
# objectives carry) and is ours or inferred wherever it says so, never captured. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
#
#   strike_oath_mission1.esp  phase_gotobunker   across the bridge to the bunker
#   strike_oath_mission2.esp  phase_hubbunker    clear the bunker, then to the mid-boss
#   strike_oath_mission3.esp  phase_midboss      the mid-boss
#   strike_oath_mission4.esp  phase_gotosilo     to the silo
#   strike_oath_mission5.esp  phase_hubsilo      the silo's four stages and rooms
#   strike_oath_mission6.esp  phase_gotoboss     to the boss room
#   strike_oath_mission7.esp  phase_boss         scan the ogre, kill the boss
#   strike_oath_mission8.esp  phase_outro        the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_oath")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: bridge is
# slice set 24, bunker 32, silo 128). The activity table's start for this strike is a stand-in
# (the first private slice set, blast); the start here is a reading of ours: the compiler wants
# the start slice to be the slice of the first phase, and the first phase goes to the bunker from
# the bridge, where the first encounter (enc_oath_bridge) is. Each later phase plays in the slice
# of the region its encounter is in.
@activity("strike_oath")
@start_slice("bridge", "phase_gotobunker")
@phase("phase_gotobunker", "bridge")
@phase("phase_hubbunker", "bunker")
@phase("phase_midboss", "bunker")
@phase("phase_gotosilo", "silo")
@phase("phase_hubsilo", "silo")
@phase("phase_gotoboss", "silo")
@phase("phase_boss", "silo")
@phase("phase_outro", "silo")

strike_oath_mission1 phase_gotobunker
strike_oath_mission2 phase_hubbunker
strike_oath_mission3 phase_midboss
strike_oath_mission4 phase_gotosilo
strike_oath_mission5 phase_hubsilo
strike_oath_mission6 phase_gotoboss
strike_oath_mission7 phase_boss
strike_oath_mission8 phase_outro

@startup()
script ss_strike_oath():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
