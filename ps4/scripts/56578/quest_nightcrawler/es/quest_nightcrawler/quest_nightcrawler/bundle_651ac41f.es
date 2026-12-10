# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\quest_nightcrawler\quest_nightcrawler\bundle_651ac41f.es
#
# The halls and the arena: the bundle 0x651ac41f (slice set 40; no name found for it). Written:
# the 16 squads (the wormway squad, the wisdom and strength halls with their transition, wave and
# dropship squads and the arena's three squads) and the five player triggers with volumes that
# share a name with a squad (pt_wisdom_hall, pt_wisdom_wave, pt_strength_hall, pt_dropship_wisdom
# and pt_dropship_strength; that each gates the squads of its name is inferred). Not written: the
# strike front and bouncers triggers and the strength bouncers trigger, the ten dynamic objects,
# the loot monitor and filter, the lower citadel monitor and location, the ambush objective, the
# squad groups, the firing areas and influencer sets, the kill volumes, the bubble volume and the
# dropship paths and the globals: nothing says what places them.

@activity_bundle(0x651ac41f)
bool wisdom_done = false
bool strength_done = false
bool arena_done = false
trigger_volume tv_wisdom_hall
player_trigger pt_wisdom_hall bind(tv_wisdom_hall)
trigger_volume tv_wisdom_wave
player_trigger pt_wisdom_wave bind(tv_wisdom_wave)
trigger_volume tv_strength_hall
player_trigger pt_strength_hall bind(tv_strength_hall)
trigger_volume tv_dropship_wisdom
player_trigger pt_dropship_wisdom bind(tv_dropship_wisdom)
trigger_volume tv_dropship_strength
player_trigger pt_dropship_strength bind(tv_dropship_strength)
squad sq_hall_wisdom
squad sq_wisdom_trans
squad sq_wisdom_wave1
squad sq_wisdom_wave2
squad sq_drop_wisdom
squad sq_drop_wisdom_cutter
squad sq_wormway
squad sq_hall_strength
squad sq_strength_trans
squad sq_strength_wave1
squad sq_strength_wave2
squad sq_drop_strength
squad sq_drop_strength_cutter
squad sq_arena
squad sq_arena_minions
squad sq_arena_minions_2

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

def begin_halls():
    sc_wisdom.wake()
    sc_strength.wake()

script sc_wisdom():
    sleep_until(pt_wisdom_hall.is_triggered())
    place_squads([sq_hall_wisdom], [])
    sleep_until(squads_dead([sq_hall_wisdom], []))
    place_squads([sq_wisdom_trans], [])
    sleep_until(squads_dead([sq_wisdom_trans], []))
    sleep_until(pt_wisdom_wave.is_triggered())
    place_squads([sq_wisdom_wave1], [])
    sleep_until(squads_dead([sq_wisdom_wave1], []))
    place_squads([sq_wisdom_wave2], [])
    sleep_until(squads_dead([sq_wisdom_wave2], []))
    sleep_until(pt_dropship_wisdom.is_triggered())
    place_squads([sq_drop_wisdom, sq_drop_wisdom_cutter], [])
    sleep_until(squads_dead([sq_drop_wisdom, sq_drop_wisdom_cutter], []))
    wisdom_done = true

script sc_strength():
    place_squads([sq_wormway], [])
    sleep_until(squads_dead([sq_wormway], []))
    sleep_until(pt_strength_hall.is_triggered())
    place_squads([sq_hall_strength], [])
    sleep_until(squads_dead([sq_hall_strength], []))
    place_squads([sq_strength_trans], [])
    sleep_until(squads_dead([sq_strength_trans], []))
    place_squads([sq_strength_wave1], [])
    sleep_until(squads_dead([sq_strength_wave1], []))
    place_squads([sq_strength_wave2], [])
    sleep_until(squads_dead([sq_strength_wave2], []))
    sleep_until(pt_dropship_strength.is_triggered())
    place_squads([sq_drop_strength, sq_drop_strength_cutter], [])
    sleep_until(squads_dead([sq_drop_strength, sq_drop_strength_cutter], []))
    strength_done = true

def halls_cleared():
    return wisdom_done and strength_done

def begin_arena():
    sc_arena.wake()

script sc_arena():
    place_squads([sq_arena], [])
    sleep_until(squads_dead([sq_arena], []))
    place_squads([sq_arena_minions], [])
    sleep_until(squads_dead([sq_arena_minions], []))
    place_squads([sq_arena_minions_2], [])
    sleep_until(squads_dead([sq_arena_minions_2], []))
    arena_done = true

def arena_cleared():
    return arena_done
