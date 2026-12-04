# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_bridge_oracle.es
#
# The Oracles: the encounter of bridge_phase02, in the bundle
# enc_raid_bridge_oracle. Seven Oracle stations named by the notes of the
# scale (vex_security_ti, do, re, mi, fa, so, la), eight sniper squads, six
# phase squads (sq_bridge_phase02a to f) and three minotaurs. Authored from the
# row names and the community's description of the D1 raid (Destinypedia,
# unverified): seven fixed Oracle positions, each to be destroyed within about
# ten to fifteen seconds or its players are Marked for Negation. Our
# arrangement: the stations come one after another in the order of the scale
# as listed (ti first), one of the phase squads with each of the first six, the
# snipers up front, the minotaurs with the third, fifth and seventh, and a
# station's time is the fifteen-second limit (an open value in the middle of
# the community's range). The Marked-for-Negation effect has no row and is not
# written. Not written: the Expulsion hydra (venus_raid_expulsion), the pit well
# (venus_raid_pit_p2), the tier hostile objects and filters, the hop-on filter,
# the squad groups, test_node and pt_test (a test row).

@activity_bundle("enc_raid_bridge_oracle")
objective obj_raid_bridge_oracle
sequence oracles_intro
venus_raid_1_oracle vex_security_ti
venus_raid_1_oracle vex_security_do
venus_raid_1_oracle vex_security_re
venus_raid_1_oracle vex_security_mi
venus_raid_1_oracle vex_security_fa
venus_raid_1_oracle vex_security_so
venus_raid_1_oracle vex_security_la
squad sq_bridge_sniper01
squad sq_bridge_sniper02
squad sq_bridge_sniper03
squad sq_bridge_sniper04
squad sq_bridge_sniper06
squad sq_bridge_sniper07
squad sq_bridge_sniper08
squad sq_bridge_sniper09
squad sq_bridge_phase02a
squad sq_bridge_phase02b
squad sq_bridge_phase02c
squad sq_bridge_phase02d
squad sq_bridge_phase02e
squad sq_bridge_phase02f
squad sq_bridge_minotaur01
squad sq_bridge_minotaur02
squad sq_bridge_minotaur03
# open value: the time a station is given
int station_seconds = 15
bool oracles_done = false

def begin():
    sc_oracles.wake()

def place_group(squads):
    for sq in squads:
        sq.set_objective(obj_raid_bridge_oracle)
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

def snipers():
    return [sq_bridge_sniper01, sq_bridge_sniper02, sq_bridge_sniper03, sq_bridge_sniper04, sq_bridge_sniper06, sq_bridge_sniper07, sq_bridge_sniper08, sq_bridge_sniper09]

def phase_squads():
    return [sq_bridge_phase02a, sq_bridge_phase02b, sq_bridge_phase02c, sq_bridge_phase02d, sq_bridge_phase02e, sq_bridge_phase02f]

# The station comes up and is given its time; it goes whether destroyed or not.
def station_round(station):
    station.appear()
    sleep_until_timeout(station.destroyed(), station_seconds)
    station.vanish()

script sc_oracles():
    oracles_intro.start()
    place_group(snipers())
    place_group([sq_bridge_phase02a])
    station_round(vex_security_ti)
    place_group([sq_bridge_phase02b])
    station_round(vex_security_do)
    place_group([sq_bridge_phase02c, sq_bridge_minotaur01])
    station_round(vex_security_re)
    place_group([sq_bridge_phase02d])
    station_round(vex_security_mi)
    place_group([sq_bridge_phase02e, sq_bridge_minotaur02])
    station_round(vex_security_fa)
    place_group([sq_bridge_phase02f])
    station_round(vex_security_so)
    place_group([sq_bridge_minotaur03])
    station_round(vex_security_la)
    sleep_until(group_dead(phase_squads()) and group_dead(snipers()))
    oracles_done = true

def cleared():
    return oracles_done
