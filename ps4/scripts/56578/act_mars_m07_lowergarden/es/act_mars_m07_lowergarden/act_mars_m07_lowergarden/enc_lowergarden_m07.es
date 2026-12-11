# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m07_lowergarden\act_mars_m07_lowergarden\enc_lowergarden_m07.es
#
# The lower garden: the bundle enc_lowergarden_m07 (slice sets 104 and 105). Written: the squads
# one run of the live capture shows activate, in that order (on the entry to 104 the foyer's
# goblins and hobgoblin and the two glyphs' squads; then the centre's hydra, the glyph anchors and
# the nexus squads; in 105 the five minion waves, and the three heart minotaurs of the heart
# prefab sp_specops_heart), the four triggers (pt_foyer, pt_glyph_a, pt_glyph_b, pt_center, each
# behind a volume; read from the names, ours) and the kiosk placement. Written besides (the 56578
# reference script's values, order and timing; the trigger each waits on is ours where the
# reference's glyph or kiosk object is not written): the two control devices
# (o_device_control_east and _west) created at 0 and set to 1 as the glyphs are reached, the two
# ghost cages (created and set to 1, then deleted), the spire's scaffolding, eye and tower of the
# door prefab (sp_specops_door), the block (up once the hydra is dead, down when the kiosk is
# used), the kiosk's own positions (0.1, then 1), the key and its lasers and the door to the heart
# (position 1, 27 s after the lasers appear). Not written: the glyph placements' object arrays,
# the glyph objects, the monitor and kill volumes, the minion objectives, the nav points and the
# boss row of type 62.

@activity_bundle("enc_lowergarden_m07")
bool glyphs_done = false
bool center_done = false
bool minions_done = false
bool center_placed = false
bool block_up = false
bool kiosk_seen = false
bool heart_door_done = false
object o_block
object o_east_ghost_cage
object o_west_ghost_cage
object o_device_control_east
object o_device_control_west
trigger_volume tv_foyer
player_trigger pt_foyer bind(tv_foyer)
trigger_volume tv_glyph_a
player_trigger pt_glyph_a bind(tv_glyph_a)
trigger_volume tv_glyph_b
player_trigger pt_glyph_b bind(tv_glyph_b)
trigger_volume tv_center
player_trigger pt_center bind(tv_center)
squad sq_minions_init_goblin_a
squad sq_minions_init_goblin_b
squad sq_minions_init_goblin_c
squad sq_minions_init_goblin_d
squad sq_minions_init_goblin_e
squad sq_minions_init_goblin_f
squad sq_minions_init_goblin_g
squad sq_minions_init_goblin_h
squad sq_minions_init_goblin_i
squad sq_minions_init_hobgoblin_a
squad sq_minions_init_hobgoblin_b
squad sq_minions_init_hobgoblin_c
squad sq_cloud_minions
squad sq_minions_a_harpy_a
squad sq_minions_a_harpy_b
squad sq_minions_a_harpy_c
squad sq_minions_a_harpy_d
squad sq_minions_a_harpy_e
squad sq_minions_a_harpy_f
squad sq_minions_b_hobgoblin_a
squad sq_minions_b_hobgoblin_b
squad sq_minions_b_goblin_a
squad sq_minions_b_goblin_b
squad sq_minions_c_minotaur_a
squad sq_minions_c_minotaur_b
squad sq_minions_c_goblin_b
squad sq_minions_c_goblin_a
squad sq_center_hydra
squad sq_foyer_goblin_a
squad sq_foyer_goblin_b
squad sq_foyer_hobgoblin
squad sq_glyph_a_hobgoblin
squad sq_glyph_a_goblin_a
squad sq_glyph_a_goblin_b
squad sq_glyph_b_harpy_a
squad sq_glyph_b_harpy_b
squad sq_glyph_b_harpy_c
squad sq_glyph_b_harpy_d
squad sq_glyph_a_anchor
squad sq_glyph_b_anchor
squad sq_nexus_a
squad sq_nexus_b
act_mars_m07_lowergarden_interact sp_placement_kiosk
act_mars_m07_lowergarden_heart sp_specops_heart
act_mars_m07_lowergarden_door sp_specops_door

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

# the two control devices and the door to the heart stand shut from the start (the 56578 reference script's value, 0)
def begin_lower():
    o_device_control_east.create()
    o_device_control_east.set_device_position(0)
    o_device_control_west.create()
    o_device_control_west.set_device_position(0)
    sp_specops_door.place_door()
    sc_west_devices.wake()
    sc_east_devices.wake()
    sc_lower.wake()

# the west glyph's devices: the Ghost's cage appears 1 s after the party reaches the glyph (ours: the reference waits for the glyph placement, which
# is not written), the control goes to 1 4 s later, and 2 s after that the spire's scaffolding and eye appear and the cage goes to 1 (the 56578
# reference script's order and timing; its glyph objects are not written)
script sc_west_devices():
    sleep_until(pt_glyph_a.is_triggered())
    sleep(1)
    o_west_ghost_cage.create()
    sleep(4)
    o_device_control_west.set_device_position(1)
    sleep(2)
    sp_specops_door.raise_scaffolding()
    o_west_ghost_cage.set_device_position(1)
    sleep(1)
    o_west_ghost_cage.delete_object()

# the east glyph's devices, the same with the tower (the cage 1 s after the glyph is reached, the control 2 s later, the tower and the cage's position 2 s
# after that); once the hydra is dead and 3 s have passed the scaffolding goes to 0 and the block comes up for 1 s before it goes to 1 (the block is
# only raised while the kiosk has not been used, ours: it is cleared when the kiosk is used and must never stay up)
script sc_east_devices():
    sleep_until(pt_glyph_b.is_triggered())
    sleep(1)
    o_east_ghost_cage.create()
    sleep(2)
    o_device_control_east.set_device_position(1)
    sleep(2)
    sp_specops_door.raise_tower()
    o_east_ghost_cage.set_device_position(1)
    sleep(1)
    o_east_ghost_cage.delete_object()
    sleep_until(center_placed)
    sleep_until(squads_dead([sq_center_hydra], []))
    sleep(3)
    sp_specops_door.lower_scaffolding()
    if not kiosk_seen:
        block_up = true
        o_block.create()
        sleep(1)
        o_block.set_device_position(1)
        if kiosk_seen:
            o_block.set_device_position(0)

# the kiosk: 1 s after it is used its position is 0.1, 5 s later 1 and the block, if it is up, goes to 0; 3 s after that the key and its lasers
# appear, 27 s after them the door to the heart goes to 1 and 4 s later the lasers are gone (the 56578 reference script's values and timing; ours
# waits for the kiosk placement's use where the reference waits for the kiosk to be active)
script sc_kiosk_devices():
    sleep_until(sp_placement_kiosk.used())
    kiosk_seen = true
    sleep(1)
    sp_placement_kiosk._object.set_device_position(0.1)
    sleep(5)
    sp_placement_kiosk._object.set_device_position(1)
    if block_up:
        o_block.set_device_position(0)
        o_block.delete_object()
    sleep(3)
    sp_specops_door.place_key()
    sleep(27)
    sp_specops_door.open_door()
    heart_door_done = true
    sleep(4)
    sp_specops_door.remove_lasers()

# The squads in the order one run of the live capture shows them activate; the triggers are read from the names (ours).
script sc_lower():
    sleep_until(pt_foyer.is_triggered())
    place_squads([sq_foyer_goblin_a, sq_foyer_goblin_b, sq_foyer_hobgoblin], [])
    sleep_until(pt_glyph_a.is_triggered())
    place_squads([sq_glyph_a_hobgoblin, sq_glyph_a_goblin_a, sq_glyph_a_goblin_b], [])
    sleep_until(pt_glyph_b.is_triggered())
    place_squads([sq_glyph_b_harpy_a, sq_glyph_b_harpy_b, sq_glyph_b_harpy_c, sq_glyph_b_harpy_d], [])
    sleep_until(squads_dead([sq_glyph_a_hobgoblin, sq_glyph_a_goblin_a, sq_glyph_a_goblin_b, sq_glyph_b_harpy_a, sq_glyph_b_harpy_b, sq_glyph_b_harpy_c, sq_glyph_b_harpy_d], []))
    glyphs_done = true
    sleep_until(pt_center.is_triggered())
    place_squads([sq_center_hydra], [])
    place_squads([sq_glyph_a_anchor, sq_glyph_b_anchor], [])
    place_squads([sq_nexus_a, sq_nexus_b], [])
    center_placed = true
    sleep_until(squads_dead([sq_center_hydra, sq_glyph_a_anchor, sq_glyph_b_anchor, sq_nexus_a, sq_nexus_b], []))
    center_done = true

def glyphs_cleared():
    return glyphs_done

def arm_kiosk():
    sp_placement_kiosk.arm()
    sc_kiosk_devices.wake()

def kiosk_used():
    return sp_placement_kiosk.used()

def heart_door_opened():
    return heart_door_done

def begin_minions():
    sc_minions.wake()

# The waves in the order one run of the live capture shows them activate in slice 105; each is placed once the one before is dead (ours).
script sc_minions():
    fight([sq_minions_init_goblin_a, sq_minions_init_goblin_b, sq_minions_init_goblin_c, sq_minions_init_goblin_d, sq_minions_init_goblin_e, sq_minions_init_goblin_f, sq_minions_init_goblin_g, sq_minions_init_goblin_h, sq_minions_init_goblin_i], [])
    fight([sq_minions_init_hobgoblin_a, sq_minions_init_hobgoblin_b, sq_minions_init_hobgoblin_c, sq_cloud_minions], [])
    fight([sq_minions_a_harpy_a, sq_minions_a_harpy_b, sq_minions_a_harpy_c, sq_minions_a_harpy_d, sq_minions_a_harpy_e, sq_minions_a_harpy_f], [])
    fight([sq_minions_b_hobgoblin_a, sq_minions_b_hobgoblin_b, sq_minions_b_goblin_a, sq_minions_b_goblin_b], [])
    fight([sq_minions_c_minotaur_a, sq_minions_c_minotaur_b, sq_minions_c_goblin_b, sq_minions_c_goblin_a], [])
    minions_done = true

def minions_cleared():
    return minions_done

def place_mino_a():
    sp_specops_heart.place_a()

def place_mino_b():
    sp_specops_heart.place_b()

def place_mino_c():
    sp_specops_heart.place_c()

def mino_a_dead():
    return sp_specops_heart.dead_a()

def mino_b_dead():
    return sp_specops_heart.dead_b()

def mino_c_dead():
    return sp_specops_heart.dead_c()
