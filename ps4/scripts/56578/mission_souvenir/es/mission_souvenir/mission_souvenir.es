# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_souvenir\mission_souvenir.es
#
# Last Rites (world mission_souvenir; activity 268 and the activities that name the same world).
# The root starts nothing of its own: it declares the five phase rows it plays from its bundle
# (named mission_souvenir: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from one
# run of the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# the abyss phase (abyss_phase) is never observed in that run and is not scripted (open); the flow
# inside a phase is read from row names and is ours or inferred wherever it says so. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   mission_souvenir_mission1.esp  lens_bridge_phase        go to the lens, get the key, summon the bridge
#   mission_souvenir_mission2.esp  lens_hallway_phase       go to the funeral
#   mission_souvenir_mission3.esp  lens_funeral_phase       the funeral, the coffin
#   mission_souvenir_mission4.esp  lens_bomb_phase          survive the Taken
#   mission_souvenir_mission5.esp  lens_outro_phase         the end (the teleport, then complete)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). The first-slice bundles
# (0x23064a8e, with eris_squad, and 0x8962f2a4) are not written.

@activity_bundle("mission_souvenir")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: lens is slice
# set 32 and abyss slice set 0; the region name of slice set 16 was not found). One run of the
# live capture (Xbox 360, build 51539; label capture) shows the client report slice 0 first (the
# first objective goes active there) and then slice 32. The script starts at 32, the activity
# table's start (the fixture's; label capture for the second report); that the approach may start
# in slice set 0 is open. All five phases play in lens (32). The capture is of one run: it gives
# the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_souvenir")
@start_slice("lens", "lens_bridge_phase")
@phase("lens_bridge_phase", "lens")
@phase("lens_hallway_phase", "lens")
@phase("lens_funeral_phase", "lens")
@phase("lens_bomb_phase", "lens")
@phase("lens_outro_phase", "lens")

mission_souvenir_mission1 lens_bridge_phase
mission_souvenir_mission2 lens_hallway_phase
mission_souvenir_mission3 lens_funeral_phase
mission_souvenir_mission4 lens_bomb_phase
mission_souvenir_mission5 lens_outro_phase

@startup()
script ss_mission_souvenir():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
