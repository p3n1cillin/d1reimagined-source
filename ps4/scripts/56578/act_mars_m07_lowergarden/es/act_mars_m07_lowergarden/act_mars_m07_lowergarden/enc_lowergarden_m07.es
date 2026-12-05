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
# behind a volume; read from the names, ours) and the kiosk placement. Not written: the glyph
# placements' object arrays, the door prefab, the glyph, door and ghost-cage objects, the devices,
# the monitor and kill volumes, the minion objectives, the nav points and the boss row of type 62.

@activity_bundle("enc_lowergarden_m07")
bool glyphs_done = false
bool center_done = false
bool minions_done = false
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
squad sq_center_hydra
squad sq_glyph_a_anchor
squad sq_glyph_b_anchor
squad sq_nexus_a
squad sq_nexus_b
act_mars_m07_lowergarden_interact sp_placement_kiosk
act_mars_m07_lowergarden_heart sp_specops_heart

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

def begin_lower():
    sc_lower.wake()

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
    sleep_until(squads_dead([sq_center_hydra, sq_glyph_a_anchor, sq_glyph_b_anchor, sq_nexus_a, sq_nexus_b], []))
    center_done = true

def glyphs_cleared():
    return glyphs_done

def arm_kiosk():
    sp_placement_kiosk.arm()

def kiosk_used():
    return sp_placement_kiosk.used()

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
