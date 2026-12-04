# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1\raid1_lens_finale.es
#
# The finale hall: the encounter of raid1_lens_finale_phase, in bundle
# 3421644485 (fnv1("raid1_lens_finale")). A glyph the party steps on starts
# it; an initial assault from the chambers and halls, blue knights, boomers,
# thrall waves on two levels, the boss squad (sq_ultra_knight, with a health
# chalice in the room) and, when the enrage timer runs out, the ogres. Who the
# boss is, is INFERRED (Crota, from the ultra knight squad and the enrage
# timer; the root's own dark_lens.sq_crota rows may be the set piece, not this
# fight). The community (unverified) has a sword bearer, a chalice, a shield
# and the Oversoul here; no row names a shield or the Oversoul, so none is
# written. The order is ours, from the objectives' names (initial assault,
# blue knights, thrall waves, ogres and thrall, enraged); the capture's one
# resolved trigger is pt_right_chamber_exit (12 s after the council's last
# reported trigger). Not written: the hostile objects (no regen, meteor, no
# radar), the meteor and wipe monitors, the wave and position timers.

@activity_bundle("raid1_lens_finale")
objective obj_ultra_knight
objective obj_knights_boomer
objective obj_initial_assault
objective obj_blue_knights
objective obj_thrall_waves
objective obj_ogres_and_thrall
objective obj_enraged
squad sq_ultra_knight
squad_member sq_ultra_knight__boss
squad sq_knights_red_center
squad sq_knights_right_chamber
squad sq_knights_left_chamber
squad sq_acolytes_left_hall
squad sq_acolytes_left_hall_initial
squad sq_acolytes_right_hall
squad sq_acolytes_right_hall_initial
squad sq_acolytes_center
squad sq_knights_boomer_right
squad sq_knights_boomer_left
squad sq_knights_blue_upper_balcony
squad sq_knights_blue_pit
squad sq_knights_cleaver_left
squad sq_knights_cleaver_right
static_array<squad, 5> sq_thrall
static_array<squad, 4> sq_thrall_upper
squad sq_ogre_left
squad_member sq_ogre_left__cell_1
squad sq_ogre_right
squad_member sq_ogre_right__cell_1
object o_start_encounter_glyph
object o_health_chalice
sequence au_wave_announce
timer ultra_knight_enrage_timer
trigger_volume tv_start_encounter_glyph
player_monitor pm_start_encounter_glyph bind(tv_start_encounter_glyph)
trigger_volume tv_upper_balcony
player_trigger pt_upper_balcony bind(tv_upper_balcony)
trigger_volume tv_left_chamber_exit
player_trigger pt_left_chamber_exit bind(tv_left_chamber_exit)
trigger_volume tv_right_chamber_exit
player_trigger pt_right_chamber_exit bind(tv_right_chamber_exit)
# Not in the rows: the enrage timer's length. A stand-in, not Bungie's value.
int enrage_seconds = 600
bool enraged = false
bool boss_dead = false

def begin():
    sc_finale.wake()
    sc_triggers.wake()
    sc_enrage.wake()

def place_group(squads, objective_row):
    for sq in squads:
        sq.set_objective(objective_row)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def assault_squads():
    return [sq_acolytes_left_hall_initial, sq_acolytes_right_hall_initial, sq_acolytes_center, sq_knights_red_center, sq_knights_right_chamber, sq_knights_left_chamber, sq_knights_cleaver_left, sq_knights_cleaver_right]

# The chambers' exits and the balcony wake their own squads as the party
# passes (the pairing is ours).
script sc_triggers():
    sleep_until(pt_upper_balcony.is_triggered())
    place_group([sq_knights_blue_upper_balcony], obj_blue_knights)
    sleep_until(pt_left_chamber_exit.is_triggered())
    place_group([sq_acolytes_left_hall], obj_initial_assault)
    sleep_until(pt_right_chamber_exit.is_triggered())
    place_group([sq_acolytes_right_hall], obj_initial_assault)

# When the timer is out he enrages and the ogres come (community,
# unverified; the capture never saw them: Crota fell first).
script sc_enrage():
    sleep_until(ultra_knight_enrage_timer.is_expired())
    enraged = true
    place_group([sq_ogre_left, sq_ogre_right], obj_enraged)

script sc_finale():
    o_start_encounter_glyph.create()
    sleep_until(pm_start_encounter_glyph.test_any_inside())
    au_wave_announce.start()
    ultra_knight_enrage_timer.reset(enrage_seconds)
    ultra_knight_enrage_timer.start()
    o_health_chalice.create()
    place_group(assault_squads(), obj_initial_assault)
    place_group([sq_ultra_knight], obj_ultra_knight)
    sleep_until(group_dead(assault_squads()))
    place_group([sq_knights_boomer_left, sq_knights_boomer_right], obj_knights_boomer)
    place_group([sq_knights_blue_pit], obj_blue_knights)
    # Thrall waves, a squad of the lower level and one of the upper in turn.
    for i in range(0, 4):
        place_group([sq_thrall[i], sq_thrall_upper[i]], obj_thrall_waves)
        sleep_until(group_dead([sq_thrall[i], sq_thrall_upper[i]]))
    place_group([sq_thrall[4]], obj_thrall_waves)
    sleep_until_timeout(sq_ultra_knight__boss.is_alive(), 30)  # open value: a boss killed before it is seen standing must not hang the phase
    sleep_until(not sq_ultra_knight__boss.is_alive())
    boss_dead = true

def cleared():
    return boss_dead
