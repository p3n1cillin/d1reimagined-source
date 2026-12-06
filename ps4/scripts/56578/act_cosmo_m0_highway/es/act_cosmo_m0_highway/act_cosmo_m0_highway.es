# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_cosmo_m0_highway\act_cosmo_m0_highway.es
#
# A Guardian Rises (world act_cosmo_m0_highway; activity 164 and the activities that name the same
# world). The root starts nothing of its own: it declares the seven phase rows of its bundle
# (named act_cosmo_m0_highway: the FNV-1 of that name is the bundle's group id) in the order they
# are played, and each phase is the mission file beside it. Authored for this project from the
# rows of the content export; the start slice, the objective order and the slice sequence come
# from one run of the live capture (Xbox 360, build 51539) of this same world (provenance label
# capture); the place of the intro and the outro phase is inferred; the flow inside a phase is
# read from row names and is ours or inferred wherever it says so. It is not Bungie's script (see
# the README beside the scripts). The bundle lists the phases in no order. The mission's dialogue
# and music sequences, its cinematics (but the outro's) and checkpoints are not written.
#
#   act_cosmo_m0_highway_mission1.esp  cosmo_m0_phase00_highway_intro   the intro (the start, inferred)
#   act_cosmo_m0_highway_mission2.esp  cosmo_m0_phase00_highway         the first objective
#   act_cosmo_m0_highway_mission3.esp  cosmo_m0_phase01_breach          investigate the wall, the weapon
#   act_cosmo_m0_highway_mission4.esp  cosmo_m0_phase01b_breach         through the breach to the graveyard
#   act_cosmo_m0_highway_mission5.esp  cosmo_m0_phase02_graveyard       the graveyard
#   act_cosmo_m0_highway_mission6.esp  cosmo_m0_phase03_hangar          the hangar
#   act_cosmo_m0_highway_mission7.esp  cosmo_m0_phase04_outro           the outro cinematic (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture (Xbox 360, build 51539) serves it, and in which order, is from that run of the live
# capture (Xbox 360, build 51539) (see the README). The dialogue and music bundle (0x3c2f5ed5) and
# the other slice bundles (public or shared with other worlds) are not written.

@activity_bundle("act_cosmo_m0_highway")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: highway is
# slice sets 112 and 113, which share one hash, breach is slice set 24, graveyard 96 and hangar
# 104 and 105, which share one hash). One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party enter slice 113 first and then move 112, 24, 96, 104, 105 (the
# completion). A phase's region here is the slice its first objective is served in: the first two
# phases in highway, the walk to the graveyard in breach (24), the graveyard phase in graveyard
# (96) and the hangar phases in hangar (104). The live capture (Xbox 360, build 51539) is of one
# run: it gives the order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_cosmo_m0_highway")
@start_slice("highway", "cosmo_m0_phase00_highway_intro")
@phase("cosmo_m0_phase00_highway_intro", "highway")
@phase("cosmo_m0_phase00_highway", "highway")
@phase("cosmo_m0_phase01_breach", "highway")
@phase("cosmo_m0_phase01b_breach", "breach")
@phase("cosmo_m0_phase02_graveyard", "graveyard")
@phase("cosmo_m0_phase03_hangar", "hangar")
@phase("cosmo_m0_phase04_outro", "hangar")

act_cosmo_m0_highway_mission1 cosmo_m0_phase00_highway_intro
act_cosmo_m0_highway_mission2 cosmo_m0_phase00_highway
act_cosmo_m0_highway_mission3 cosmo_m0_phase01_breach
act_cosmo_m0_highway_mission4 cosmo_m0_phase01b_breach
act_cosmo_m0_highway_mission5 cosmo_m0_phase02_graveyard
act_cosmo_m0_highway_mission6 cosmo_m0_phase03_hangar
act_cosmo_m0_highway_mission7 cosmo_m0_phase04_outro

@startup()
script ss_act_cosmo_m0_highway():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
