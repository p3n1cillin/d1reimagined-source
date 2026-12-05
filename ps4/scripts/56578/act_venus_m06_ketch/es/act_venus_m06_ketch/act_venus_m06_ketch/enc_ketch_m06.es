# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m06_ketch\act_venus_m06_ketch\enc_ketch_m06.es
#
# The ketch: the encounter of phase_ketch_goto_throne and phase_ketch_kill_captain, in the bundle
# enc_ketch_m06 (slice set 88). The equipment, hall and control squads (the control room's anchor,
# servitor and two side squads), the throne's squads and the captain (squad sq_throne_captain,
# member __captain) with his dregs, shanks and vandals. Authored from the row names; the order,
# and which squads come at which volume, are ours (the rows say neither). Not written: the candy
# objects (explosive), the squad groups (the rows list no children), the spawn volumes
# (pt_spawn01, pt_spawn02) and the encounter's AI objective.

@activity_bundle("enc_ketch_m06")
bool throne_done = false
trigger_volume tv_hall
player_trigger pt_hall bind(tv_hall)
trigger_volume tv_right_mc
player_trigger pt_right_mc bind(tv_right_mc)
trigger_volume tv_left_mc
player_trigger pt_left_mc bind(tv_left_mc)
trigger_volume tv_front_throne
player_trigger pt_front_throne bind(tv_front_throne)
trigger_volume tv_throne
player_trigger pt_throne bind(tv_throne)
squad_member sq_throne_captain__captain
squad sq_equipment01
squad sq_equipment02
squad sq_equipment03
squad sq_hall_dregs
squad sq_hall_vandals
squad sq_control_anchor
squad sq_control01
squad sq_control02
squad sq_control03
squad sq_control_servitor
squad sq_control_right_mc
squad sq_control_left_mc
squad sq_throne_front
squad sq_throne_back
squad sq_throne_captain
squad sq_captain_dreg01
squad sq_captain_dreg02
squad sq_captain_shanks01
squad sq_captain_shanks02
squad sq_captain_vandals

def place_group(squads):
    for sq in squads:
        sq.place()

def place_arrays(groups):
    for group in groups:
        for sq in group:
            sq.place()

def place_squads(squads, groups):
    place_group(squads)
    place_arrays(groups)

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def arrays_dead(groups):
    for group in groups:
        for sq in group:
            if sq.alive_count() > 0:
                return false
    return true

def squads_dead(squads, groups):
    return group_dead(squads) and arrays_dead(groups)

# Place a group (single squads and arrays of squads) and wait for it to be dead.
def fight(squads, groups):
    place_squads(squads, groups)
    sleep_until(squads_dead(squads, groups))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_approach():
    sc_approach.wake()

script sc_approach():
    fight([sq_equipment01, sq_equipment02, sq_equipment03], [])
    sleep_until(pt_hall.is_triggered())
    fight([sq_hall_dregs, sq_hall_vandals, sq_control_anchor, sq_control01, sq_control02, sq_control03, sq_control_servitor], [])
    sleep_until(pt_right_mc.is_triggered())
    fight([sq_control_right_mc], [])
    sleep_until(pt_left_mc.is_triggered())
    fight([sq_control_left_mc], [])

def begin_throne():
    sc_throne.wake()

script sc_throne():
    sleep_until(pt_front_throne.is_triggered())
    fight([sq_throne_front, sq_throne_back], [])
    sleep_until(pt_throne.is_triggered())
    place_squads([sq_throne_captain, sq_captain_dreg01, sq_captain_dreg02, sq_captain_shanks01, sq_captain_shanks02, sq_captain_vandals], [])
    wait_fall(sq_throne_captain__captain)
    sleep_until(squads_dead([sq_captain_dreg01, sq_captain_dreg02, sq_captain_shanks01, sq_captain_shanks02, sq_captain_vandals], []))
    throne_done = true

def captain_dead():
    return throne_done
