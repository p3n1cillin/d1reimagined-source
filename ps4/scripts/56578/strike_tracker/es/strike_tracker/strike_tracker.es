# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_tracker\strike_tracker.es
#
# Echo Chamber (world strike_tracker; activity 89 and the weekly, nightfall and playlist strike
# activities that name the same world). The root starts nothing of its own: it declares the six
# phase rows of its bundle (named strike_tracker: the FNV-1 of that name is the bundle's group id)
# in the order they are played, and each phase is the mission file beside it. Authored for this
# project from the rows of the content export; the phase order, the start slice and each phase's
# slice come from the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the flow inside a phase is read from row names and is ours or inferred wherever it
# says so. It is not Bungie's script (see the README beside the scripts). The bundle lists the
# phases in no order.
#
#   strike_tracker_mission1.esp  goto_southerntides_phase       to the Southern Tides
#   strike_tracker_mission2.esp  gates_southerntides_phase      find, get and bring the charge through the campus
#   strike_tracker_mission3.esp  fallen_northerntides_phase     to the Northern Tides, the Vex and the Taken there, the tracker door
#   strike_tracker_mission4.esp  goto_tracker_phase             to the Tracker
#   strike_tracker_mission5.esp  boss_tracker_phase             enter, disrupt the power, kill the harpy
#   strike_tracker_mission6.esp  end_tracker_phase              the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_tracker")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: northern_tides
# is slice set 104, southern_tides 168, tracker 200). Each encounter bundle is in the slice set of
# the region its name carries. The live capture (Xbox 360, build 51539; label capture) shows the
# party start in the public slice 224 (warp_ruins) and move 224, 168, 104, 200: the start and the
# phase regions here follow it. A goto objective is active in the slice before its destination and
# is done by a trigger volume in the destination, so goto_southerntides_phase plays in warp_ruins
# (224) and goto_tracker_phase in the Northern Tides (104), the slice the party leaves for the
# Tracker; the other phases play in the slice their own name carries. The capture is of one run:
# it gives the order and the slices, not timings, and no timing is taken from it.
@activity("strike_tracker")
@start_slice("warp_ruins", "goto_southerntides_phase")
@phase("goto_southerntides_phase", "warp_ruins")
@phase("gates_southerntides_phase", "southern_tides")
@phase("fallen_northerntides_phase", "northern_tides")
@phase("goto_tracker_phase", "northern_tides")
@phase("boss_tracker_phase", "tracker")
@phase("end_tracker_phase", "tracker")

strike_tracker_mission1 goto_southerntides_phase
strike_tracker_mission2 gates_southerntides_phase
strike_tracker_mission3 fallen_northerntides_phase
strike_tracker_mission4 goto_tracker_phase
strike_tracker_mission5 boss_tracker_phase
strike_tracker_mission6 end_tracker_phase

@startup()
script ss_strike_tracker():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
