# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany\raid_epiphany_knight_boss.es
#
# Warpriest: the encounter of knight_boss_phase, in bundle 4175372950
# (fnv1("raid_epiphany_knight_boss")). Three glyph plates the party holds
# wake the Warpriest; four waves of Hive (the community's four shooting
# rounds), the Oculus between them with the three monoliths to hide behind,
# and the Warpriest's own squad. Authored from the row names and the
# community description of the D1 raid; the pairing of waves with rounds is
# ours. Not written: the Taken blights, the phylactery and the lurk and psion
# turrets (README, open items).

@activity_bundle(0xF8DF2296)
objective obj_ultra_knight
objective obj_wave_1
objective obj_wave_2
objective obj_wave_3
objective obj_wave_4
objective obj_wave_trash
objective obj_wave_backfill
objective obj_glyph_guardian
objective obj_knight_guardian
squad sq_ultra_knight
squad_member sq_ultra_knight__boss
static_array<squad, 3> sq_wave_1_anchors_1
static_array<squad, 3> sq_wave_1_anchors_2
static_array<squad, 3> sq_wave_2_anchors_1
static_array<squad, 3> sq_wave_2_anchors_2
static_array<squad, 3> sq_wave_3_anchors_1
static_array<squad, 3> sq_wave_3_anchors_2
static_array<squad, 3> sq_wave_4_anchors_1
static_array<squad, 3> sq_wave_4_anchors_2
static_array<squad, 8> sq_wave_trash
static_array<squad, 4> sq_wave_backfill
static_array<squad, 6> sq_glyph_guardian
static_array<squad, 3> sq_knight_guardian
squad sq_visage
static_array<raid_epiphany_monolith, 3> monoliths
object boss_spawner_object
object o_zoom_to_object
object o_alpha_strike
sequence seq_roar
timer enrage_timer
bool boss_dead = false
bool oculus_done = false

@startup()
script ss_knight_boss():
    sq_ultra_knight.set_objective(obj_ultra_knight)
    for sq in sq_wave_trash:
        sq.set_objective(obj_wave_trash)
    for sq in sq_wave_backfill:
        sq.set_objective(obj_wave_backfill)
    for sq in sq_glyph_guardian:
        sq.set_objective(obj_glyph_guardian)
    for sq in sq_knight_guardian:
        sq.set_objective(obj_knight_guardian)
    for sq in sq_wave_1_anchors_1:
        sq.set_objective(obj_wave_1)
    for sq in sq_wave_1_anchors_2:
        sq.set_objective(obj_wave_1)
    for sq in sq_wave_2_anchors_1:
        sq.set_objective(obj_wave_2)
    for sq in sq_wave_2_anchors_2:
        sq.set_objective(obj_wave_2)
    for sq in sq_wave_3_anchors_1:
        sq.set_objective(obj_wave_3)
    for sq in sq_wave_3_anchors_2:
        sq.set_objective(obj_wave_3)
    for sq in sq_wave_4_anchors_1:
        sq.set_objective(obj_wave_4)
    for sq in sq_wave_4_anchors_2:
        sq.set_objective(obj_wave_4)

def begin():
    sc_warpriest.wake()

def plates_held():
    return monoliths[0].glyph_held() and monoliths[1].glyph_held() and monoliths[2].glyph_held()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# One shooting round: its two anchor groups, its pair of trash squads and one
# backfill squad (8 trash and 4 backfill squads over four waves).
def place_wave(n):
    if n == 1:
        for sq in sq_wave_1_anchors_1:
            sq.place()
        for sq in sq_wave_1_anchors_2:
            sq.place()
    elif n == 2:
        for sq in sq_wave_2_anchors_1:
            sq.place()
        for sq in sq_wave_2_anchors_2:
            sq.place()
    elif n == 3:
        for sq in sq_wave_3_anchors_1:
            sq.place()
        for sq in sq_wave_3_anchors_2:
            sq.place()
    else:
        for sq in sq_wave_4_anchors_1:
            sq.place()
        for sq in sq_wave_4_anchors_2:
            sq.place()
    sq_wave_trash[(n - 1) * 2].place()
    sq_wave_trash[(n - 1) * 2 + 1].place()
    sq_wave_backfill[n - 1].place()

def wave_dead(n):
    if n == 1:
        return group_dead(sq_wave_1_anchors_1) and group_dead(sq_wave_1_anchors_2)
    elif n == 2:
        return group_dead(sq_wave_2_anchors_1) and group_dead(sq_wave_2_anchors_2)
    elif n == 3:
        return group_dead(sq_wave_3_anchors_1) and group_dead(sq_wave_3_anchors_2)
    return group_dead(sq_wave_4_anchors_1) and group_dead(sq_wave_4_anchors_2)

script sc_warpriest():
    for monolith in monoliths:
        monolith.raise_glyph()
    # He wakes when all three plates are held (community (Destinypedia),
    # unverified).
    sleep_until(plates_held())
    seq_roar.start()
    boss_spawner_object.create()
    sq_ultra_knight.place()
    for sq in sq_knight_guardian:
        sq.place()
    for sq in sq_glyph_guardian:
        sq.place()
    # community (Destinypedia), unverified: ten minutes; the sources also say
    # four shooting rounds, and disagree. The timer only runs here.
    enrage_timer.reset(600)
    enrage_timer.start()
    for n in range(1, 5):
        place_wave(n)
        sleep_until(wave_dead(n))
        # After a round the Oculus looks: the party hides behind a monolith,
        # each used once (three monoliths, four rounds: the last round has none
        # left, which is the wipe the community describes).
        if n < 4:
            monoliths[n - 1].raise_stone()
            sleep_until(monoliths[n - 1].hidden_behind())
            monoliths[n - 1].spend()
    sleep_until(not sq_ultra_knight__boss.is_alive())
    boss_dead = true
    oculus_done = true

def cleared():
    return boss_dead

def enraged():
    return enrage_timer.is_expired()
