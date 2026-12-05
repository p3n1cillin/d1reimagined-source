# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_souvenir\mission_souvenir\bundle_04c4619a.es
#
# The funeral and the bomb: the bundle 0x04c4619a (slice set 32; no name found for it). Written:
# the squads one run of the live capture shows change, in that order (the wizard, the catwalk,
# tower and pit patrols; then the Taken's snipers, bottom and thralls, the adds, the right and
# left squads, the tower squads, the back squads, the ogre and the centurion), the deathsinger
# chants objects, the Taken effect object, the five blights and the four teleport points. Not
# written: the Oryx and knight squads, the worshipper squads, the bouncer, the failure squads, the
# anchors, the hop-ons (tomb activated and teleport; no verb writes them), the performances, the
# battleship device and the tomb sequence: one run of the live capture does not show them change,
# or the language has no verb for them.

@activity_bundle(0x04c4619a)
bool funeral_done = false
bool bomb_done = false
object deathsinger_chants_a
object deathsinger_chants_b
object deathsinger_chants_c
object deathsinger_chants_d
object teleport_point
object teleport_point_1
object teleport_point_2
object teleport_point_3
squad taken_right_sniper_squad
squad taken_left_sniper_squad
squad taken_bottom_squad
squad taken_right_thrall_squad
squad taken_left_thrall_squad
squad taken_left_adds_squad
squad taken_right_adds_squad
squad taken_right_squad
squad taken_left_squad
squad taken_left_tower_squad
squad taken_right_tower_squad
squad taken_right_back_squad
squad taken_left_back_squad
squad ultra_ogre_squad
squad ultra_centurion_squad
squad wizard_squad
squad left_catwalk_patrol_squad
squad right_catwalk_patrol_squad
squad left_tower_patrol_squad
squad right_tower_patrol_squad
squad left_pit_patrol_squad
squad center_pit_patrol_squad
squad right_pit_patrol_squad
mission_souvenir_blight left_front_blight
mission_souvenir_blight right_front_blight
mission_souvenir_blight left_back_blight
mission_souvenir_blight right_back_blight
mission_souvenir_blight center_back_blight
mission_souvenir_taken_fx taken_fx_controller_lens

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

def arm_chants():
    deathsinger_chants_a.create()
    deathsinger_chants_b.create()
    deathsinger_chants_c.create()
    deathsinger_chants_d.create()

def begin_funeral():
    sc_funeral.wake()

# The squads in the order one run of the live capture shows them change; the placement is ours, the order is capture.
script sc_funeral():
    place_squads([wizard_squad, left_catwalk_patrol_squad, right_catwalk_patrol_squad, left_tower_patrol_squad, right_tower_patrol_squad, left_pit_patrol_squad, center_pit_patrol_squad, right_pit_patrol_squad], [])
    sleep_until(squads_dead([wizard_squad, left_catwalk_patrol_squad, right_catwalk_patrol_squad, left_tower_patrol_squad, right_tower_patrol_squad, left_pit_patrol_squad, center_pit_patrol_squad, right_pit_patrol_squad], []))
    funeral_done = true

def funeral_cleared():
    return funeral_done

def arm_bomb():
    taken_fx_controller_lens.arm()
    left_front_blight.arm()
    right_front_blight.arm()
    left_back_blight.arm()
    right_back_blight.arm()
    center_back_blight.arm()

def begin_bomb():
    sc_bomb.wake()

# The Taken squads in the six steps one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_bomb():
    place_squads([taken_right_sniper_squad, taken_left_sniper_squad, taken_bottom_squad, taken_right_thrall_squad, taken_left_thrall_squad], [])
    sleep_until(squads_dead([taken_right_sniper_squad, taken_left_sniper_squad, taken_bottom_squad, taken_right_thrall_squad, taken_left_thrall_squad], []))
    place_squads([taken_left_adds_squad, taken_right_adds_squad], [])
    sleep_until(squads_dead([taken_left_adds_squad, taken_right_adds_squad], []))
    place_squads([taken_right_squad, taken_left_squad], [])
    sleep_until(squads_dead([taken_right_squad, taken_left_squad], []))
    place_squads([taken_left_tower_squad, taken_right_tower_squad], [])
    sleep_until(squads_dead([taken_left_tower_squad, taken_right_tower_squad], []))
    place_squads([taken_right_back_squad, taken_left_back_squad], [])
    sleep_until(squads_dead([taken_right_back_squad, taken_left_back_squad], []))
    place_squads([ultra_ogre_squad, ultra_centurion_squad], [])
    sleep_until(squads_dead([ultra_ogre_squad, ultra_centurion_squad], []))
    bomb_done = true

def bomb_cleared():
    return bomb_done

def arm_teleports():
    teleport_point.create()
    teleport_point_1.create()
    teleport_point_2.create()
    teleport_point_3.create()
