# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot\bundle_9e35e180.es
#
# The courtyard: the bundle 0x9e35e180 (slice set 0; no name found for it). Written: the squads
# one run of the live capture shows change after the party enters slice 0 (the three summoners and
# the first, second and fourth sentries). Not written: the mezzanine, the other sentries, the door
# sentries, the champion, shard and blight squads, the blight and shard objects, the monitors, the
# triggers and the objectives: one run of the live capture does not show them change and what
# places them is not in the rows.

@activity_bundle(0x9e35e180)
squad summoner1_squad
squad summoner2_squad
squad summoner3_squad
squad sentry1_squad
squad sentry2_squad
squad sentry4_squad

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

def place_courtyard():
    place_squads([summoner1_squad, summoner2_squad, summoner3_squad, sentry1_squad, sentry2_squad, sentry4_squad], [])
