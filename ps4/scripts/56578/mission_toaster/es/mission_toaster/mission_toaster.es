# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_toaster\mission_toaster.es
#
# Outbound Signal (world mission_toaster; activity 270 and the activities that name the same
# world). The root starts nothing of its own: it declares the five phase rows of its bundle (named
# mission_toaster: the FNV-1 of that name is the bundle's group id) in the order they are played,
# and each phase is the mission file beside it. Authored for this project from the rows of the
# content export; the start slice, the objective order and the slice sequence come from one run of
# the live capture (Xbox 360, build 51539) of this same world (provenance label capture); the
# places of the breech phase (first) and the outro phase (last) are inferred; the flow inside a
# phase is read from row names and is ours or inferred wherever it says so. It is not Bungie's
# script (see the README beside the scripts). The bundle lists the phases in no order. The
# mission's dialogue and music sequences, its cinematics and checkpoints are not written.
#
#   mission_toaster_mission1.esp  infiltrate_breech_phase      the breech (inferred first, the start)
#   mission_toaster_mission2.esp  assassinate_hold_phase       go to the hold, kill the officers
#   mission_toaster_mission3.esp  infiltrate_deck_phase        go to the deck
#   mission_toaster_mission4.esp  defend_deck_phase            defend the Ghost on the deck
#   mission_toaster_mission5.esp  phase_toaster_outro          the end (inferred last)
#
# The encounters are the mission's own bundles; none has a name found, so each is a file named for
# its group id. Which phase and objective a squad belongs to is ours; that one run of the live
# capture serves it, and in which order, is capture (see the README). Public-instance content that
# the same slices serve is not part of the mission script and is not written. The dialogue and
# trigger bundle (0x24360d4c) is not written.

@activity_bundle("mission_toaster")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: breech is
# slice set 8, hold 96 and deck 88). One run of the live capture (Xbox 360, build 51539; label
# capture) shows the party start in slice 8 (the fixture's) and move 8, 96, 88. A phase's region
# here is the slice its first objective is served in: the first two phases in breech (8), the deck
# phase's goto in hold (96) and the last two in deck (88). The capture is of one run: it gives the
# order and the slices, not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("mission_toaster")
@start_slice("breech", "infiltrate_breech_phase")
@phase("infiltrate_breech_phase", "breech")
@phase("assassinate_hold_phase", "breech")
@phase("infiltrate_deck_phase", "hold")
@phase("defend_deck_phase", "deck")
@phase("phase_toaster_outro", "deck")

mission_toaster_mission1 infiltrate_breech_phase
mission_toaster_mission2 assassinate_hold_phase
mission_toaster_mission3 infiltrate_deck_phase
mission_toaster_mission4 defend_deck_phase
mission_toaster_mission5 phase_toaster_outro

@startup()
script ss_mission_toaster():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
