# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_reliquary\strike_reliquary.es
#
# Fallen S.A.B.E.R. (world strike_reliquary; activity 72 and the strike activities that name the
# same world). The root starts nothing of its own: it declares the 7 phase rows of its bundle
# (named strike_reliquary: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# row names of the content export; it is not Bungie's script and there is no live capture of
# this strike (see the README beside the scripts). The bundle lists the phases in no order and
# their names carry no numbers: the order below is read from the phase rows' own names and from
# the names of the objectives and triggers the encounter bundles hold (README, "Phase order"),
# and is labelled inferred.
#
#   strike_reliquary_mission1.esp  goto_drysea_phase               through the Dry Sea to the Hive shore
#   strike_reliquary_mission2.esp  warsat_hiveshore_phase          the war satellite's waves at the Hive shore
#   strike_reliquary_mission3.esp  goto_hiveshore_phase_reliquary  the pod door, then to Mind A
#   strike_reliquary_mission4.esp  access_minda_phase              into Mind A: fodder, blight, the carry
#   strike_reliquary_mission5.esp  fodder_crypt_phase              the crypt's fodder, to the catwalk
#   strike_reliquary_mission6.esp  kill_crypt_phase                the crypt's boss
#   strike_reliquary_mission7.esp  cleanup_crypt_phase             the end of the strike
#
# The encounters are in the folder beside this file, each in the bundle whose group id its
# @activity_bundle names (README, "Bundle names").

@activity_bundle("strike_reliquary")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes).
# ball is slice set 8 (the activity table's start), hive_shore 120, mind_a 128 and crypt 40. The
# first phase plays in the start slice, each later one in the slice set of the place it works
# in. Open: whether the first phase should play in the start slice, as here, is not known.
@activity("strike_reliquary")
@start_slice("ball", "goto_drysea_phase")
@phase("goto_drysea_phase", "ball")
@phase("warsat_hiveshore_phase", "hive_shore")
@phase("goto_hiveshore_phase_reliquary", "hive_shore")
@phase("access_minda_phase", "mind_a")
@phase("fodder_crypt_phase", "crypt")
@phase("kill_crypt_phase", "crypt")
@phase("cleanup_crypt_phase", "crypt")

strike_reliquary_mission1 goto_drysea_phase
strike_reliquary_mission2 warsat_hiveshore_phase
strike_reliquary_mission3 goto_hiveshore_phase_reliquary
strike_reliquary_mission4 access_minda_phase
strike_reliquary_mission5 fodder_crypt_phase
strike_reliquary_mission6 kill_crypt_phase
strike_reliquary_mission7 cleanup_crypt_phase

@startup()
script ss_strike_reliquary():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
