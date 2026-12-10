# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_word\mission_word.es
#
# Bad Blood (world mission_word; activity 457). The root starts nothing of its own: it declares
# the six phase rows of its bundle (named mission_word: the FNV-1 of that name is the bundle's
# group id) in the order they are played, and each phase is the mission file beside it. Authored
# for this project from the rows of the content export. There is no live capture of this world (no
# run of the live capture, Xbox 360, build 51539, exists for it): the order of its phases,
# objectives and slices is inferred from the row names (the phase rows are foundry_start,
# tanker_key, tanker_lock, tanker_clues, fortress_discovery and fortress_end, the export lists
# their objectives in that order, and the mission's dialogue sequences (seq_boots,
# seq_goto_tanker, seq_key, seq_opening, seq_clues, seq_goto_fortress and so on) follow it); the
# way to confirm it is a lab run. Every start slice, objective order and squad assignment here is
# ours or inferred.. It is not Bungie's script (see the README beside the scripts). The bundle
# lists the phases in no order. The mission's dialogue and music sequences and checkpoints are not
# written.
#
#   mission_word_mission1.esp  phase_foundry_start          the foundry, go to the tanker (the start)
#   mission_word_mission2.esp  phase_tanker_key             the skirmish, the key, the miniboss
#   mission_word_mission3.esp  phase_tanker_lock            the dock, the five locks
#   mission_word_mission4.esp  phase_tanker_clues           open the containers, collect the clues
#   mission_word_mission5.esp  phase_fortress_discovery     the fortress: discover, defenses, surprise, info
#   mission_word_mission6.esp  phase_fortress_end           the end (inferred last)
#
# The encounters are the mission's own bundles (one served in slice set 8, three in slice set 136
# and one in slice set 48); no name was found for any, so each is a file named for its group id.
# Which phase and objective a squad belongs to is ours (inferred from the row names and the slice
# sets the bundles are served in; see the README). The bundles of the other slice sets and the
# mission's dialogue bundle are not written.

@activity_bundle("mission_word")
# The regions are the slice sets' own where FNV-1 of a name equals the region hash: tanker is
# slice set 136 and fortress is slice set 48 (the names of the other slice sets that were found
# are bridge 24, tomb 152, silo 128, refinery 104, grotto 64, hangar 80 and ship 120; no name was
# found for the rest). The first phase starts in slice set 8 because that is where the bundle of
# the start squads is served (inferred, no name found for the region: its hash is written); the
# key, lock and clues phases are in tanker; the discovery phase starts in tanker too (its
# objectives walk to the fortress, and its squads are served in fortress); the end is in fortress.
# The world has 25 slice sets: the others are served by none of the six phases and are not
# written. The world table's start (slice set 0) is not changed here, see the README.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_word")
@start_slice(0xD14405B8, "phase_foundry_start")
@phase("phase_foundry_start", 0xD14405B8)
@phase("phase_tanker_key", "tanker")
@phase("phase_tanker_lock", "tanker")
@phase("phase_tanker_clues", "tanker")
@phase("phase_fortress_discovery", "tanker")
@phase("phase_fortress_end", "fortress")

mission_word_mission1 phase_foundry_start
mission_word_mission2 phase_tanker_key
mission_word_mission3 phase_tanker_lock
mission_word_mission4 phase_tanker_clues
mission_word_mission5 phase_fortress_discovery
mission_word_mission6 phase_fortress_end

@startup()
script ss_mission_word():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
