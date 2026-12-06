# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_screw_dlc01\quest_screw_dlc01.es
#
# Ritual of Sacrifice (world quest_screw_dlc01; activities 213 and 612 and the activities that
# name the same world). The root starts nothing of its own: it declares the four phase rows of its
# bundle (named quest_screw_dlc01: the FNV-1 of that name is the bundle's group id) in the order
# they are played, and each phase is the mission file beside it. Authored for this project from
# the rows of the content export. There is no live capture of this world (no run of the live
# capture, Xbox 360, build 51539, exists for it): the order of its phases, objectives and slices
# is inferred from the row names (the phases' own names carry the numbers 00 to 03, and the squads
# and triggers are in the bundles of the one slice set the phases name, strength); the way to
# confirm it is a lab run. Every start slice, objective order and squad assignment here is ours or
# inferred.. It is not Bungie's script (see the README beside the scripts). The bundle lists the
# phases in no order. The mission's dialogue and music sequences, its cinematics and checkpoints
# are not written.
#
#   quest_screw_dlc01_mission1.esp  screw_goto_phase00     go to the temple (the start)
#   quest_screw_dlc01_mission2.esp  screw_kill_phase01     the temple's middle
#   quest_screw_dlc01_mission3.esp  screw_boss_phase02     the final encounter, endure
#   quest_screw_dlc01_mission4.esp  screw_end_phase03      the end (inferred last)
#
# The encounters are the mission's own bundles (served in slice set 88 only; the other slice
# bundles are shared with other worlds or public and are not written); neither has a name found,
# so each is a file named for its group id. Which phase and objective a squad belongs to is ours
# (inferred from the row names; see the README).

@activity_bundle("quest_screw_dlc01")
# The regions are the slice sets' own (FNV-1 of the names equals the region hash: strength is
# slice set 88). The phases that name a location name strength; the mission's own bundles are
# served in that slice set only. The other slice sets of the world's table (the public sets 8, 16
# and 48, and the sets named launchtubes, lowercitadel, uppercitadel and wisdom, whose bundles
# other worlds share) are not part of the script; the start is a reading of ours.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("quest_screw_dlc01")
@start_slice("strength", "screw_goto_phase00")
@phase("screw_goto_phase00", "strength")
@phase("screw_kill_phase01", "strength")
@phase("screw_boss_phase02", "strength")
@phase("screw_end_phase03", "strength")

quest_screw_dlc01_mission1 screw_goto_phase00
quest_screw_dlc01_mission2 screw_kill_phase01
quest_screw_dlc01_mission3 screw_boss_phase02
quest_screw_dlc01_mission4 screw_end_phase03

@startup()
script ss_quest_screw_dlc01():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
