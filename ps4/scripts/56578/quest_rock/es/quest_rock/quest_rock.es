# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_rock\quest_rock.es
#
# A March of Fire (world quest_rock; activity 264). The root starts nothing of its own: it
# declares the six phase rows of its bundle (named quest_rock: the FNV-1 of that name is the
# bundle's group id) in the order they are played, and each phase is the mission file beside it.
# Authored for this project from the rows of the content export. There is no live capture of this
# world (no run of the live capture, Xbox 360, build 51539, exists for it): the order of its
# phases, objectives and slices is inferred from the row names (the phase rows are opening_cri,
# engineering_goto, engineering_get_cache, dig_site_goto, dig_site_kill_vex and dig_site_scan; the
# export lists the dig site's phases in the order kill_vex, scan, goto, so their order is read
# from the objectives' names (find the Sunbreakers, kill the Vex, scan the Titan) and is ours);
# the way to confirm it is a lab run. Every start slice, objective order and squad assignment here
# is ours or inferred.. It is not Bungie's script (see the README beside the scripts). The bundle
# lists the phases in no order. There is no end phase row: the last phase completes the activity.
# The mission's dialogue and music sequences and checkpoints are not written.
#
#   quest_rock_mission1.esp  phase_opening_cri              the opening cinematic (the start)
#   quest_rock_mission2.esp  phase_engineering_goto         travel to engineering
#   quest_rock_mission3.esp  phase_engineering_get_cache    find the antenna
#   quest_rock_mission4.esp  phase_dig_site_goto            find the Sunbreakers
#   quest_rock_mission5.esp  phase_dig_site_kill_vex        kill the Vex
#   quest_rock_mission6.esp  phase_dig_site_scan            scan the Titan, the end (inferred last)
#
# The encounters are the mission's own bundles (the engineering bundle is served in slice set 56
# and the dig site's in slice set 40; no other world serves either); no name was found for either,
# so each is a file named for its group id. Which phase and objective a squad belongs to is ours
# (inferred from the row names; see the README). The mission's dialogue and music bundle
# (0xaaaa42df) is not written, nor are the bundles the world's other slice sets serve.

@activity_bundle("quest_rock")
# The regions are the slice sets' own (FNV-1 of the name equals the region hash: engineering is
# slice set 56, dig_site 40 and plaza 120 and 121). The world has 28 slice sets: the others are
# served by none of the phases and are not written. The first phase starts in plaza, the region of
# slice set 121, whose state hash is the FNV-1 of phase_opening_cri (inferred: a state belongs to
# the mission phase it is named for); the world table's start (slice set 0, a stand-in) is not
# changed here, see the README.
# slices: inferred from the row names and the slice state hashes (no capture); test targets, not constants
@activity("quest_rock")
@start_slice("plaza", "phase_opening_cri")
@phase("phase_opening_cri", "plaza")
@phase("phase_engineering_goto", "engineering")
@phase("phase_engineering_get_cache", "engineering")
@phase("phase_dig_site_goto", "dig_site")
@phase("phase_dig_site_kill_vex", "dig_site")
@phase("phase_dig_site_scan", "dig_site")

quest_rock_mission1 phase_opening_cri
quest_rock_mission2 phase_engineering_goto
quest_rock_mission3 phase_engineering_get_cache
quest_rock_mission4 phase_dig_site_goto
quest_rock_mission5 phase_dig_site_kill_vex
quest_rock_mission6 phase_dig_site_scan

@startup()
script ss_quest_rock():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
