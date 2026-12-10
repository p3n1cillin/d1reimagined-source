# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_memory\mission_memory\bundle_d04b35d2.es
#
# The breach: the bundle 0xd04b35d2 (slice set 16; no name found for it). Written: the fake boss
# and the servitors, and the ambush in four waves (snipers and fodder; bouncers, pipe hoppers and
# the two dropships; more fodder, the pipe shanks and the two bombers; the catwalk and final
# servitors) and the captain: 25 squads. The groups and their order are ours (inferred from the
# names). Not written: the two test squads, the two trickle respawn squads, the highway barrier
# and the eleven Siva areas of denial (objects), the three enemy objectives (fake boss, ambush and
# boss ambush), the pilots' actor rows, the nanite swarm hop-on and its filter, the dropship path
# points, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0xd04b35d2)
bool fake_done = false
bool ambush_done = false
squad sq_captain_boss_fake
squad sq_servitors
squad sq_sniper_near1
squad sq_sniper_near2
squad sq_sniper_far1
squad sq_sniper_far2
squad sq_fodder_near1
squad sq_fodder_near2
squad sq_fodder_far1
squad sq_fodder_far2
squad sq_bouncer_near
squad sq_bouncer_far
squad sq_pipe_hoppers
squad sq_dropship_near
squad sq_dropship_far
squad sq_fodder_near3
squad sq_fodder_far3
squad sq_fodder_far4
squad sq_fodder_far5
squad sq_pipe_shanks
squad sq_dropship_bomber
squad sq_dropship_bomber_reverse
squad sq_servitor_catwalk
squad sq_servitor_final
squad sq_captain_boss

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

def begin_fake():
    sc_fake.wake()

script sc_fake():
    place_squads([sq_captain_boss_fake, sq_servitors], [])
    sleep_until(squads_dead([sq_captain_boss_fake, sq_servitors], []))
    fake_done = true

def fake_cleared():
    return fake_done

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    place_squads([sq_sniper_near1, sq_sniper_near2, sq_sniper_far1, sq_sniper_far2, sq_fodder_near1, sq_fodder_near2, sq_fodder_far1, sq_fodder_far2], [])
    sleep_until(squads_dead([sq_sniper_near1, sq_sniper_near2, sq_sniper_far1, sq_sniper_far2, sq_fodder_near1, sq_fodder_near2, sq_fodder_far1, sq_fodder_far2], []))
    place_squads([sq_bouncer_near, sq_bouncer_far, sq_pipe_hoppers, sq_dropship_near, sq_dropship_far], [])
    sleep_until(squads_dead([sq_bouncer_near, sq_bouncer_far, sq_pipe_hoppers, sq_dropship_near, sq_dropship_far], []))
    place_squads([sq_fodder_near3, sq_fodder_far3, sq_fodder_far4, sq_fodder_far5, sq_pipe_shanks, sq_dropship_bomber, sq_dropship_bomber_reverse], [])
    sleep_until(squads_dead([sq_fodder_near3, sq_fodder_far3, sq_fodder_far4, sq_fodder_far5, sq_pipe_shanks, sq_dropship_bomber, sq_dropship_bomber_reverse], []))
    place_squads([sq_servitor_catwalk, sq_servitor_final], [])
    sleep_until(squads_dead([sq_servitor_catwalk, sq_servitor_final], []))
    place_squads([sq_captain_boss], [])
    sleep_until(squads_dead([sq_captain_boss], []))
    ambush_done = true

def ambush_cleared():
    return ambush_done
