# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_portal_2_redux\venus_portal_2_redux\enc_technogod_portal2_redux.es
#
# The Technogod: the encounter of phase_technogod_objective_redux and
# phase_technogod_boss_redux, in the bundle enc_technogod_portal2_redux. Structure and
# flow are our base world's (venus_portal_2: the first fight, the soul coffin, the
# Archon with servitors, shanks, vandals and captains); the rows differ. Gone from
# the base: sq_vex_snipers, sq_ledge01..03, sq_lower01, sq_drop01 and 02, and the
# tier-two names of the servitor and captains (now sq_boss_servitor_tier2 and
# sq_boss_captains_tier2). New: a Taken set (init, melee, ranged, snipers, fodder
# top and bottom, mid fodder, anchor and heavy, each with a tier two where the rows
# have one) for the new pf_kill_taken objective, and a Taken Archon (sq_boss_taken,
# ultra captain member) for pf_summon_taken_boss and pf_kill_taken_boss. The order,
# and which squads go with which objective, are ours. Not written: the skiffs'
# flight, the invincible hop-on, the boss monitor's use, the filters, the squad
# groups (the rows list no children), the AI objective, the props.

@activity_bundle("enc_technogod_portal2_redux")
venus_portal_2_redux_coffin soul_coffin_prefab
bool fallen_done = false
bool taken_done = false
bool boss_done = false
bool taken_boss_done = false
trigger_volume tv_summon_boss
player_trigger pt_summon_boss bind(tv_summon_boss)
squad_member sq_boss__ultra_captain
squad_member sq_boss_taken__ultra_captain
squad sq_boss
squad sq_boss_taken
squad sq_vex
squad sq_fallen_init
squad sq_ledge_sniper01
squad sq_ledge_sniper02
squad sq_shock_daggers01
squad sq_shock_daggers02
squad sq_shock_shanks01
squad sq_shock_shanks02
squad sq_boss_servitor
squad sq_boss_servitor_tier2
squad sq_boss_shanks_btm01
squad sq_boss_shanks_btm02
squad sq_boss_shanks_top01
squad sq_boss_shanks_top02
squad sq_boss_invis_vandals_top
squad sq_boss_invis_vandals_btm01
squad sq_boss_invis_vandals_btm02
squad sq_boss_captains
squad sq_boss_captains_tier2
squad sq_skiff01
squad sq_skiff02
squad sq_init_taken
squad sq_taken_melee01
squad sq_taken_melee02
squad sq_taken_ranged01
squad sq_taken_ranged02
squad sq_taken_sniper01
squad sq_taken_sniper02
squad sq_taken_fodder_btm01
squad sq_taken_fodder_btm02
squad sq_taken_fodder_top01
squad sq_taken_fodder_top02
squad sq_taken_mid_fodder_top
squad sq_taken_mid_fodder_btm01
squad sq_taken_mid_fodder_btm02
squad sq_taken_anchor
squad sq_taken_anchor_tier2
squad sq_taken_heavy
squad sq_taken_heavy_tier2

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
    fight([sq_fallen_init, sq_vex, sq_ledge_sniper01])
    fight([sq_ledge_sniper02, sq_shock_daggers01, sq_shock_daggers02])
    fight([sq_shock_shanks01, sq_shock_shanks02])
    fight([sq_skiff01])
    fight([sq_skiff02])
    fallen_done = true

def fallen_cleared():
    return fallen_done

def begin_taken():
    sc_taken.wake()

script sc_taken():
    fight([sq_init_taken, sq_taken_melee01, sq_taken_melee02])
    fight([sq_taken_ranged01, sq_taken_ranged02, sq_taken_sniper01, sq_taken_sniper02])
    fight([sq_taken_fodder_top01, sq_taken_fodder_top02, sq_taken_mid_fodder_top])
    fight([sq_taken_fodder_btm01, sq_taken_fodder_btm02, sq_taken_mid_fodder_btm01, sq_taken_mid_fodder_btm02])
    fight([sq_taken_anchor, sq_taken_anchor_tier2, sq_taken_heavy, sq_taken_heavy_tier2])
    taken_done = true

def taken_cleared():
    return taken_done

def raise_coffin():
    soul_coffin_prefab.raise()

def at_coffin():
    return pt_summon_boss.is_triggered()

def begin_boss():
    sc_boss.wake()

# The servitors, shanks and vandals come first, the captains with them, then the Archon.
script sc_boss():
    fight([sq_boss_servitor, sq_boss_shanks_top01, sq_boss_shanks_top02])
    fight([sq_boss_servitor_tier2, sq_boss_shanks_btm01, sq_boss_shanks_btm02])
    fight([sq_boss_invis_vandals_top, sq_boss_invis_vandals_btm01, sq_boss_invis_vandals_btm02])
    fight([sq_boss_captains, sq_boss_captains_tier2])
    place_group([sq_boss])
    wait_fall(sq_boss__ultra_captain)
    soul_coffin_prefab.drop()
    boss_done = true

def boss_dead():
    return boss_done

# The Taken Archon (pf_kill_taken_boss): placed once the party has summoned it
# (pf_summon_taken_boss); the rows have one coffin, so the same volume answers.
def begin_taken_boss():
    sc_taken_boss.wake()

script sc_taken_boss():
    place_group([sq_boss_taken])
    wait_fall(sq_boss_taken__ultra_captain)
    taken_boss_done = true

def taken_boss_dead():
    return taken_boss_done
