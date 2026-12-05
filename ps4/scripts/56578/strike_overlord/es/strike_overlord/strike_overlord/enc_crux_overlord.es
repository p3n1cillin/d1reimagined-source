# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_overlord\strike_overlord\enc_crux_overlord.es
#
# The crux: the encounter of crux_boss, in the bundle whose group id is 0xfe74a4d7 (slice set
# 80, region crux; its name was not found, so the file name is ours). Three rounds of Cabal at
# the arena's start volume (pt_crux_start), then the two bosses (sq_boss_mortar and
# sq_boss_melee, each with its actor), and the six device controls the party uses to disable the
# turrets (o_device_control_1 to 6, each an object with an interactable bound to it). That the
# controls are the turrets' (the phase's objective is pf_disable_turrets) is our reading of the
# names. Authored from the row names; the order of the squads is ours. Not written: the central
# pillar and the generator, the ammo squads and crates, the boss machines and safeguards, the
# slippery and ultra-health hop-ons, the scan ghost.

@activity_bundle(0xFE74A4D7)
bool bosses_done = false
object o_device_control_1
object o_device_control_2
object o_device_control_3
object o_device_control_4
object o_device_control_5
object o_device_control_6
squad sq_boss_mortar
squad_member sq_boss_mortar__boss_mortar
squad sq_boss_melee
squad_member sq_boss_melee__boss_melee
squad sq_psions01
squad sq_psions02
squad sq_phalanx01
squad sq_enforcers_lite01
squad sq_enforcers_lite02
squad sq_legionary01
squad sq_legionary02
squad sq_centurion01
squad sq_enforcers_heavy01
squad sq_enforcers_heavy02
squad sq_mixed01
squad sq_mixed02
squad sq_mixed03
squad sq_enforcers_anchor01
squad sq_enforcers_anchor02
trigger_volume tv_crux_start
player_trigger pt_crux_start bind(tv_crux_start)
interactable _control1
interactable _control2
interactable _control3
interactable _control4
interactable _control5
interactable _control6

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

def user_import():
    _control1.import_only_bind(o_device_control_1)
    _control2.import_only_bind(o_device_control_2)
    _control3.import_only_bind(o_device_control_3)
    _control4.import_only_bind(o_device_control_4)
    _control5.import_only_bind(o_device_control_5)
    _control6.import_only_bind(o_device_control_6)

def begin_bosses():
    sc_bosses.wake()

script sc_bosses():
    sleep_until(pt_crux_start.is_triggered())
    fight([sq_psions01, sq_psions02, sq_phalanx01, sq_enforcers_lite01, sq_enforcers_lite02])
    fight([sq_legionary01, sq_legionary02, sq_centurion01, sq_enforcers_heavy01, sq_enforcers_heavy02])
    fight([sq_mixed01, sq_mixed02, sq_mixed03, sq_enforcers_anchor01, sq_enforcers_anchor02])
    place_group([sq_boss_mortar, sq_boss_melee])
    wait_fall(sq_boss_mortar__boss_mortar)
    wait_fall(sq_boss_melee__boss_melee)
    bosses_done = true

def bosses_dead():
    return bosses_done

def arm_controls():
    o_device_control_1.create()
    _control1.enable_all_players()
    o_device_control_2.create()
    _control2.enable_all_players()
    o_device_control_3.create()
    _control3.enable_all_players()
    o_device_control_4.create()
    _control4.enable_all_players()
    o_device_control_5.create()
    _control5.enable_all_players()
    o_device_control_6.create()
    _control6.enable_all_players()

def controls_used():
    if not _control1.is_active():
        return false
    if not _control2.is_active():
        return false
    if not _control3.is_active():
        return false
    if not _control4.is_active():
        return false
    if not _control5.is_active():
        return false
    if not _control6.is_active():
        return false
    return true
