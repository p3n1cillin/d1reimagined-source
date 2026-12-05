# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2\venus_portal_2\enc_fallen_dock_portal2.es
#
# The dock: the encounter of phase_dock_objective01 and phase_dock_defend, in the
# bundle enc_fallen_dock_portal2 (slice set 48). Two Fallen squads, five Vex squads,
# three waves (a minotaur and goblins; goblins, hobgoblins and snipers; a hydra and
# harpies), a second tier (hobgoblins and a hydra), four cloud squads (each with a
# cloud member), the door terminal (pf_door_terminal) and the engagement monitor.
# Authored from the row names; the order is ours. Not written: the AI objective,
# the squad groups (the rows list no children), the engagement volume's use beyond
# starting the waves, the two kill volumes and the twenty props.

@activity_bundle("enc_fallen_dock_portal2")
venus_portal_2_door pf_door_terminal
bool clear_done = false
bool defend_done = false
squad sq_fallen01
squad sq_fallen02
squad sq_vex01
squad sq_vex02
squad sq_vex_top
squad sq_vex_snipers
trigger_volume tv_engagement
player_monitor pm_engagement bind(tv_engagement)
squad sq_wave01_minotaur
squad sq_wave01_goblins01
squad sq_wave01_goblins02
squad sq_cloud01
squad sq_cloud02
squad sq_wave02_goblins01
squad sq_wave02_goblins02
squad sq_wave02_hobgoblins
squad sq_wave02_snipers
squad sq_cloud03
squad sq_wave03_hydra
squad sq_wave03_harpies01
squad sq_wave03_harpies02
squad sq_cloud04
squad sq_tier2_hobgoblins
squad sq_tier2_hydra

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_clear():
    sc_clear.wake()

script sc_clear():
    fight([sq_fallen01, sq_fallen02])
    fight([sq_vex01, sq_vex02])
    fight([sq_vex_top, sq_vex_snipers])
    clear_done = true

def clear_cleared():
    return clear_done

def arm_terminal():
    pf_door_terminal.arm()

def terminal_used():
    return pf_door_terminal.used()

def begin_defend():
    sc_defend.wake()

# The party engages (the monitor), then the three waves and the second tier, each
# with a cloud squad between them.
script sc_defend():
    sleep_until(pm_engagement.test_any_inside())
    fight([sq_wave01_minotaur, sq_wave01_goblins01, sq_wave01_goblins02])
    fight([sq_cloud01, sq_cloud02])
    fight([sq_wave02_goblins01, sq_wave02_goblins02, sq_wave02_hobgoblins, sq_wave02_snipers])
    fight([sq_cloud03])
    fight([sq_wave03_hydra, sq_wave03_harpies01, sq_wave03_harpies02])
    fight([sq_cloud04])
    fight([sq_tier2_hobgoblins, sq_tier2_hydra])
    defend_done = true

def defend_cleared():
    return defend_done
