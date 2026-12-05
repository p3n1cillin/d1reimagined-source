# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_darksnow\mission_darksnow\bundle_b38f4748.es
#
# The stronghold: the bundle 0xb38f4748 (slice set 24; no name found for it). Written: the two
# squads one run of the live capture shows change, in that order (back_anchor_squad,
# running_cabal_squad). Not written: the other squads (mid, anchor, ledge, below-ledge, dropship,
# scare-tactics and crawler squads, which stay idle in that run), the objects, the explosion and
# damage sequences, the triggers and their volumes, the command scripts, the firing areas and the
# squad groups: one run of the live capture does not show them change and what places them is not
# in the rows.

@activity_bundle(0xb38f4748)
squad back_anchor_squad
squad running_cabal_squad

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

def place_stronghold():
    place_squads([back_anchor_squad], [])
    place_squads([running_cabal_squad], [])
