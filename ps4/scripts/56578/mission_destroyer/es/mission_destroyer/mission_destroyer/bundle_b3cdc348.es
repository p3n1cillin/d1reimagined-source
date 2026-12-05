# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_destroyer\mission_destroyer\bundle_b3cdc348.es
#
# The block: the bundle 0xb3cdc348 (slice set 0; no name found for it). Written: the squads one
# run of the live capture shows change after the party enters slice 0, in that order (the
# summoners, the mezzanine squads, the shadows, the first sentries, the hounds 3 to 6, the third
# and the fifth and sixth sentries, the Kraken, the twenty swarm squads one after another, then
# the Kraken's adds), and the bubbling tar object. The split into the three groups the phases
# place is ours. Not written: the first two hounds, the seventh and eighth, the fourth sentry, the
# carry prefab and its filter, the stun and immune hop-ons and filters, the monitors, the
# triggers, the sentry alert tasks, the objectives and the ultra ogre performance: one run of the
# live capture does not show them change, or the language has no verb for them.

@activity_bundle(0xb3cdc348)
bool recon_done = false
bool contain_done = false
bool kraken_done = false
object bubbling_tar
squad kraken_squad
squad swarm_s01_squad
squad swarm_s02_squad
squad swarm_s03_squad
squad swarm_s04_squad
squad swarm_s05_squad
squad swarm_s06_squad
squad swarm_s07_squad
squad swarm_s08_squad
squad swarm_s09_squad
squad swarm_s10_squad
squad swarm_s11_squad
squad swarm_s12_squad
squad swarm_s13_squad
squad swarm_s14_squad
squad swarm_s15_squad
squad swarm_s16_squad
squad swarm_s17_squad
squad swarm_s18_squad
squad swarm_s19_squad
squad swarm_s20_squad
squad summoner1_squad
squad summoner2_squad
squad summoner3_squad
squad mezzanine1_squad
squad mezzanine2_squad
squad shadow1_squad
squad shadow2_squad
squad shadow3_squad
squad sentry1_squad
squad sentry2_squad
squad hound3_squad
squad hound4_squad
squad hound5_squad
squad hound6_squad
squad sentry3_squad
squad sentry5_squad
squad sentry6_squad
squad kraken_add1_squad
squad kraken_add2_squad
squad kraken_add3_squad
squad kraken_add4_squad
squad kraken_add5_squad
squad kraken_add6_squad
squad kraken_add7_squad
squad kraken_add8_squad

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

def begin_recon():
    sc_recon.wake()

# The squads in the order one run of the live capture shows them change; the placement and the wait between steps are ours, the order is capture.
script sc_recon():
    place_squads([summoner1_squad, summoner2_squad, summoner3_squad], [])
    sleep_until(squads_dead([summoner1_squad, summoner2_squad, summoner3_squad], []))
    place_squads([mezzanine1_squad, mezzanine2_squad], [])
    sleep_until(squads_dead([mezzanine1_squad, mezzanine2_squad], []))
    place_squads([shadow1_squad, shadow2_squad], [])
    sleep_until(squads_dead([shadow1_squad, shadow2_squad], []))
    place_squads([shadow3_squad], [])
    sleep_until(squads_dead([shadow3_squad], []))
    place_squads([sentry1_squad, sentry2_squad], [])
    sleep_until(squads_dead([sentry1_squad, sentry2_squad], []))
    recon_done = true

def recon_cleared():
    return recon_done

def begin_contain():
    sc_contain.wake()

script sc_contain():
    place_squads([hound3_squad, hound4_squad], [])
    sleep_until(squads_dead([hound3_squad, hound4_squad], []))
    place_squads([hound5_squad, hound6_squad], [])
    sleep_until(squads_dead([hound5_squad, hound6_squad], []))
    place_squads([sentry3_squad], [])
    sleep_until(squads_dead([sentry3_squad], []))
    place_squads([sentry5_squad, sentry6_squad], [])
    sleep_until(squads_dead([sentry5_squad, sentry6_squad], []))
    contain_done = true

def begin_kraken():
    sc_kraken.wake()

script sc_kraken():
    bubbling_tar.create()
    place_squads([kraken_squad], [])
    place_squads([swarm_s01_squad], [])
    sleep_until(squads_dead([swarm_s01_squad], []))
    place_squads([swarm_s02_squad], [])
    sleep_until(squads_dead([swarm_s02_squad], []))
    place_squads([swarm_s03_squad], [])
    sleep_until(squads_dead([swarm_s03_squad], []))
    place_squads([swarm_s04_squad], [])
    sleep_until(squads_dead([swarm_s04_squad], []))
    place_squads([swarm_s05_squad], [])
    sleep_until(squads_dead([swarm_s05_squad], []))
    place_squads([swarm_s06_squad], [])
    sleep_until(squads_dead([swarm_s06_squad], []))
    place_squads([swarm_s07_squad], [])
    sleep_until(squads_dead([swarm_s07_squad], []))
    place_squads([swarm_s08_squad], [])
    sleep_until(squads_dead([swarm_s08_squad], []))
    place_squads([swarm_s09_squad], [])
    sleep_until(squads_dead([swarm_s09_squad], []))
    place_squads([swarm_s10_squad], [])
    sleep_until(squads_dead([swarm_s10_squad], []))
    place_squads([swarm_s11_squad], [])
    sleep_until(squads_dead([swarm_s11_squad], []))
    place_squads([swarm_s12_squad], [])
    sleep_until(squads_dead([swarm_s12_squad], []))
    place_squads([swarm_s13_squad], [])
    sleep_until(squads_dead([swarm_s13_squad], []))
    place_squads([swarm_s14_squad], [])
    sleep_until(squads_dead([swarm_s14_squad], []))
    place_squads([swarm_s15_squad], [])
    sleep_until(squads_dead([swarm_s15_squad], []))
    place_squads([swarm_s16_squad], [])
    sleep_until(squads_dead([swarm_s16_squad], []))
    place_squads([swarm_s17_squad], [])
    sleep_until(squads_dead([swarm_s17_squad], []))
    place_squads([swarm_s18_squad], [])
    sleep_until(squads_dead([swarm_s18_squad], []))
    place_squads([swarm_s19_squad], [])
    sleep_until(squads_dead([swarm_s19_squad], []))
    place_squads([swarm_s20_squad], [])
    sleep_until(squads_dead([swarm_s20_squad], []))
    place_squads([kraken_add1_squad, kraken_add2_squad, kraken_add3_squad, kraken_add4_squad, kraken_add5_squad, kraken_add6_squad], [])
    sleep_until(squads_dead([kraken_add1_squad, kraken_add2_squad, kraken_add3_squad, kraken_add4_squad, kraken_add5_squad, kraken_add6_squad], []))
    place_squads([kraken_add7_squad, kraken_add8_squad], [])
    sleep_until(squads_dead([kraken_add7_squad, kraken_add8_squad], []))
    sleep_until(squads_dead([kraken_squad], []))
    kraken_done = true

def kraken_cleared():
    return kraken_done
