# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_research\mission_research.es
#
# A Symbol of Honor (world mission_research; activity 459). The root starts nothing of its own: it
# declares the four phase rows of its bundle (named mission_research: the FNV-1 of that name is
# the bundle's group id) in the order they are played, and each phase is the mission file beside
# it. Authored for this project from the rows of the content export. There is no live capture of
# this world (no run of the live capture, Xbox 360, build 51539, exists for it): the order of its
# phases, objectives and slices is inferred from the row names (the phases are prep, fight, fight2
# and boss, and their objectives are named console, library, workshop, activate_turrets and
# defend, defuse_bomb1, defuse_bomb2 and boss); the way to confirm it is a lab run. Every start
# slice, objective order and squad assignment here is ours or inferred.. It is not Bungie's script
# (see the README beside the scripts). The bundle lists the phases in no order. The mission's
# dialogue and music sequences and checkpoints are not written.
#
#   mission_research_mission1.esp  phase_prep     the preparations: console to defence (the start)
#   mission_research_mission2.esp  phase_fight    defuse the first bomb
#   mission_research_mission3.esp  phase_fight2   defuse the second bomb
#   mission_research_mission4.esp  phase_boss     the boss, the end (inferred last)
#
# The encounter is the mission's own bundle (0xc7ffb218, served in the world's one slice set); no
# name was found for it, so it is a file named for its group id. Which phase and objective a squad
# belongs to is ours (inferred from the row names; see the README).

@activity_bundle("mission_research")
# The world has one slice set (0) and so one region, pvp_city_battleground (the FNV-1 of that name
# equals the region hash). Every phase is in it.
# slices: inferred from the row names (no capture); test targets, not constants
@activity("mission_research")
@start_slice("pvp_city_battleground", "phase_prep")
@phase("phase_prep", "pvp_city_battleground")
@phase("phase_fight", "pvp_city_battleground")
@phase("phase_fight2", "pvp_city_battleground")
@phase("phase_boss", "pvp_city_battleground")

mission_research_mission1 phase_prep
mission_research_mission2 phase_fight
mission_research_mission3 phase_fight2
mission_research_mission4 phase_boss

@startup()
script ss_mission_research():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
