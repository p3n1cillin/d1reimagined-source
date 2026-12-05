# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2\venus_portal_2\enc_technogod_portal2.es
#
# The Technogod: the encounter of phase_technogod_objective02 and
# phase_technogod_boss, in the bundle enc_technogod_portal2 (slice set 176). The first
# Fallen, the Vex and their snipers, three ledge squads and a lower one, two
# ledge snipers, two shock-dagger and two shock-shank squads, two skiffs and two drops;
# the Archon's squad (sq_boss, ultra captain member) with a servitor, a tier-two
# servitor, shanks above and below, invisible vandals above and below and two
# captain squads; the soul coffin (soul_coffin_prefab) and its summoning volume
# (pt_summon_boss) and the boss monitor. Authored from the row names; the order, and
# which squads belong to the first objective, are ours. Not written: the skiffs'
# flight (their members and enter and exit paths), the invincible hop-on, the boss
# monitor's use, the filters, the squad groups (the rows list no children), the AI
# objective and the props.

@activity_bundle("enc_technogod_portal2")
venus_portal_2_coffin soul_coffin_prefab
bool fallen_done = false
bool boss_done = false
squad sq_fallen_init
squad sq_vex
squad sq_vex_snipers
squad sq_ledge01
squad sq_ledge02
squad sq_ledge_sniper01
squad sq_ledge03
squad sq_lower01
squad sq_ledge_sniper02
squad sq_shock_daggers01
squad sq_shock_daggers02
squad sq_shock_shanks01
squad sq_shock_shanks02
squad sq_skiff01
squad sq_drop01
squad sq_skiff02
squad sq_drop02
trigger_volume tv_summon_boss
player_trigger pt_summon_boss bind(tv_summon_boss)
squad sq_boss_servitor
squad sq_boss_shanks_top01
squad sq_boss_shanks_top02
squad sq_boss_tier2_servitor
squad sq_boss_shanks_btm01
squad sq_boss_shanks_btm02
squad sq_boss_invis_vandals_top
squad sq_boss_invis_vandals_btm01
squad sq_boss_invis_vandals_btm02
squad sq_boss_tier2_captains01
squad sq_boss_tier2_captains02
squad sq_boss
squad_member sq_boss__ultra_captain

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

def begin_fallen():
    sc_fallen.wake()

script sc_fallen():
    fight([sq_fallen_init, sq_vex, sq_vex_snipers])
    fight([sq_ledge01, sq_ledge02, sq_ledge_sniper01])
    fight([sq_ledge03, sq_lower01, sq_ledge_sniper02])
    fight([sq_shock_daggers01, sq_shock_daggers02])
    fight([sq_shock_shanks01, sq_shock_shanks02])
    fight([sq_skiff01, sq_drop01])
    fight([sq_skiff02, sq_drop02])
    fallen_done = true

def fallen_cleared():
    return fallen_done

def raise_coffin():
    soul_coffin_prefab.raise()

def at_coffin():
    return pt_summon_boss.is_triggered()

def begin_boss():
    sc_boss.wake()

# The servitors, shanks and vandals come first, the captains with them, then the Archon.
script sc_boss():
    fight([sq_boss_servitor, sq_boss_shanks_top01, sq_boss_shanks_top02])
    fight([sq_boss_tier2_servitor, sq_boss_shanks_btm01, sq_boss_shanks_btm02])
    fight([sq_boss_invis_vandals_top, sq_boss_invis_vandals_btm01, sq_boss_invis_vandals_btm02])
    fight([sq_boss_tier2_captains01, sq_boss_tier2_captains02])
    place_group([sq_boss])
    wait_fall(sq_boss__ultra_captain)
    soul_coffin_prefab.drop()
    boss_done = true

def boss_dead():
    return boss_done
