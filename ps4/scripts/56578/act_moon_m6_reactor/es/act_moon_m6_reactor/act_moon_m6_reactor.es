# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_moon_m6_reactor\act_moon_m6_reactor.es
#
# Shrine of Oryx (world act_moon_m6_reactor; activity 182 and the activities that name the same
# world). The root starts nothing of its own: it declares the six phase rows of its bundle (named
# act_moon_m6_reactor: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export; the start slice, the objective order and the slice sequence come from the
# live capture (Xbox 360, build 51539) of this same world (provenance label capture); the order of
# the first phase (phase_hellmouth) is inferred; the flow inside a phase is read from row names
# and is ours or inferred wherever it says so. It is not Bungie's script (see the README beside
# the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics and checkpoints are not written.
#
#   act_moon_m6_reactor_mission1.esp  phase_hellmouth              the start (inferred: the intro)
#   act_moon_m6_reactor_mission2.esp  phase_uppercitadel           goto the Upper Citadel, kill
#   act_moon_m6_reactor_mission3.esp  phase_wisdom                 goto Wisdom, exit
#   act_moon_m6_reactor_mission4.esp  phase_reactor                goto the reactor, kill, button
#   act_moon_m6_reactor_mission5.esp  phase_reactor_darkness       the boss
#   act_moon_m6_reactor_mission6.esp  phase_reactor_final          destroy the reactor, the end
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README).

@activity_bundle("act_moon_m6_reactor")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: hellmouth is
# slice set 16, uppercitadel 96, lowercitadel 40, wisdom 104, reactor 72). The live capture (Xbox
# 360, build 51539; label capture) shows the party start in slice 16 (the activity table's
# private_start of 24 is never seen) and move 16, 96, 40, 104, 72. A phase's region here is the
# slice its own name carries; a goto objective is active in the slice before its destination (the
# first goto is active in 16 and is done after the party enters 96, the wisdom goto is active in
# 40 and then 104). The capture is of one run: it gives the order and the slices, not timings, and
# no timing is taken from it.
@activity("act_moon_m6_reactor")
@start_slice("hellmouth", "phase_hellmouth")
@phase("phase_hellmouth", "hellmouth")
@phase("phase_uppercitadel", "uppercitadel")
@phase("phase_wisdom", "wisdom")
@phase("phase_reactor", "reactor")
@phase("phase_reactor_darkness", "reactor")
@phase("phase_reactor_final", "reactor")

act_moon_m6_reactor_mission1 phase_hellmouth
act_moon_m6_reactor_mission2 phase_uppercitadel
act_moon_m6_reactor_mission3 phase_wisdom
act_moon_m6_reactor_mission4 phase_reactor
act_moon_m6_reactor_mission5 phase_reactor_darkness
act_moon_m6_reactor_mission6 phase_reactor_final

@startup()
script ss_act_moon_m6_reactor():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
