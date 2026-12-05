# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_topknot\mission_topknot\bundle_4e8d6ed0.es
#
# The patrols: the bundle 0x4e8d6ed0 (slice set 8; no name found for it), a public-style set of
# patrol encounters that one run of the live capture serves on the mission host. Written: the
# prefabs one run of the live capture shows change on the entry to slice 8, in that order (the
# Cabal power patrols a and then ribs a, the Hive plateau patrol a, the Cabal ribs patrol a with
# its dropship, the Cabal power patrol b, the Cabal plateau patrol a's squads 0, 2 and 1, then the
# power ribs patrol a's dropship). Which squads of the Hive plateau patrol changed is not stated:
# all four are placed (open). Not written: every other prefab of the bundle (the other patrols,
# the champion encounters, the Taken blight sets, the objectives and monitors, the beacons and
# screens, the champion summon terminals, the landing zone device): one run of the live capture
# does not show them change and what places them is not in the rows.

@activity_bundle(0x4e8d6ed0)
mission_topknot_patrol1 sp_pow_ca_ent_a
mission_topknot_patrol1_ship sp_pow_ca_ribs_a
mission_topknot_patrol4 sp_enc_hi_plateau_a
mission_topknot_patrol1_ship sp_enc_ca_ribs_a
mission_topknot_patrol1 sp_pow_ca_ent_b
mission_topknot_patrol3 sp_enc_ca_plateau_a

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

def place_patrols():
    sp_pow_ca_ent_a.place_squad()
    sp_pow_ca_ribs_a.place_squad()
    sp_enc_hi_plateau_a.place_all()
    sp_enc_ca_ribs_a.place_squad()
    sp_enc_ca_ribs_a.place_dropship()
    sp_pow_ca_ent_b.place_squad()
    sp_enc_ca_plateau_a.place_one(0)
    sp_enc_ca_plateau_a.place_one(2)
    sp_enc_ca_plateau_a.place_one(1)
    sp_pow_ca_ribs_a.place_dropship()
