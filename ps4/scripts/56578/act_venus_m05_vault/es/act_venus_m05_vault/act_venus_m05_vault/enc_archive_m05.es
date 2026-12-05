# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_venus_m05_vault\act_venus_m05_vault\enc_archive_m05.es
#
# The Archive's interior: the encounter of phase_archive_objective01, in the bundle
# enc_archive_m05 (slice set 0). The two downstairs squads and the shanks, the upper sniper, the
# vault's two anchors (one with a captain) and the back squad, with the archive and back volumes.
# Authored from the row names; the order is ours (the rows say neither). Not written: the candy
# objects (explosive), the 33 firing areas and their influencers, the squad groups (the rows list
# no children), the back volumes' use (pt_back_mc01, pt_back_mc02) and the bundle's AI objective.

@activity_bundle("enc_archive_m05")
bool fight_done = false
trigger_volume tv_archive01
player_trigger pt_archive01 bind(tv_archive01)
squad sq_downstairs_shanks
squad sq_downstairs01
squad sq_downstairs02
squad sq_upper_sniper
squad sq_anchor_vault01
squad sq_anchor_vault02
squad sq_back_mc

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

def begin_fight():
    sc_fight.wake()

# The downstairs squads when the party is in the archive, then the upper sniper,
# the vault's anchors and the back squad.
script sc_fight():
    sleep_until(pt_archive01.is_triggered())
    fight([sq_downstairs_shanks, sq_downstairs01, sq_downstairs02], [])
    fight([sq_upper_sniper], [])
    fight([sq_anchor_vault01, sq_anchor_vault02, sq_back_mc], [])
    fight_done = true

def cleared():
    return fight_done
