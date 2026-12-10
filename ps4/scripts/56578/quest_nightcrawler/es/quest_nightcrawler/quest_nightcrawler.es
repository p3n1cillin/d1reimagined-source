# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_nightcrawler\quest_nightcrawler.es
#
# The Archon-Slayer (world quest_nightcrawler; activity 222). The root starts nothing of its own:
# it declares the three phase rows of its bundle (named quest_nightcrawler: the FNV-1 of that name
# is the bundle's group id) in the order they are played, and each phase is the mission file
# beside it. Authored for this project from the rows of the content export. There is no live
# capture of this world (no run of the live capture, Xbox 360, build 51539, exists for it): the
# order of its phases, objectives and slices is inferred from the row names (the phase rows are
# wormway, lowercitadel and lowercitadel_end, the export lists them in that order, and the bundles
# of the two regions are served in slice sets of those names); the way to confirm it is a lab run.
# Every start slice, objective order and squad assignment here is ours or inferred.. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences and checkpoints are not written.
#
#   quest_nightcrawler_mission1.esp  phase_wormway            the turret, kill the thrall (the start)
#   quest_nightcrawler_mission2.esp  phase_lowercitadel       the ledge, kill the captain
#   quest_nightcrawler_mission3.esp  phase_lowercitadel_end   the end (inferred last)
#
# The encounters are the mission's own bundles (one served in slice set 112, two in slice set 40);
# no name was found for any, so each is a file named for its group id. Which phase and objective a
# squad belongs to is ours (inferred from the row names and the slice sets the bundles are served
# in; see the README). The bundles of the other slice sets are not written.

@activity_bundle("quest_nightcrawler")
# The regions are the slice sets' own (FNV-1 of the name equals the region hash: wormway is slice
# set 112 and lowercitadel is slice set 40). The world has 13 slice sets: the other eleven (among
# them hellmouth, strength, uppercitadel and wisdom, whose names also equal their hashes) are
# served by none of the three phases and are not written. The first phase starts in wormway, the
# region of the first phase row in the export (inferred); the world table's start (slice set 24, a
# stand-in) is not changed here, see the README.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("quest_nightcrawler")
@start_slice("wormway", "phase_wormway")
@phase("phase_wormway", "wormway")
@phase("phase_lowercitadel", "lowercitadel")
@phase("phase_lowercitadel_end", "lowercitadel")

quest_nightcrawler_mission1 phase_wormway
quest_nightcrawler_mission2 phase_lowercitadel
quest_nightcrawler_mission3 phase_lowercitadel_end

@startup()
script ss_quest_nightcrawler():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
