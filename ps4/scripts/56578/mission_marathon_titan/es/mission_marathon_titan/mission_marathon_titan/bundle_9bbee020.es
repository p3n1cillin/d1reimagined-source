# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_marathon_titan\mission_marathon_titan\bundle_9bbee020.es
#
# The solar forge: the bundle 0x9bbee020 (slice set 0; no name found for it). Written: the forge
# object, its spark and the ghost scan sphere, the six laser beam objects, the three beam squads
# (one focus, two emitters), the eight ambush squads with their eight cloud squads, and the two
# laser placements (pf_placement_activate_laser and pf_placement_focus_laser, each an object with
# an interactable). The first emitter with the first laser, the second emitter and the focus squad
# with the second, and the ambush squads in two groups of four are ours (inferred from the names).
# Not written: the two enemy objectives (obj_pre_forge and obj_ambush), the squad members (the
# goblins and clouds), the three devices (d_*), the two laser activation sequences, the laser
# origins, the squad group, the firing areas and influencer sets: nothing says what places them.

@activity_bundle(0x9bbee020)
bool lasers1_done = false
bool lasers2_done = false
bool ambush_done = false
object o_solar_forge
object o_ghost_scan_sphere
object o_solar_forge_spark
squad sq_beam_emitter01
object o_laser1a
object o_laser1b
object o_laser1c
object o_laser1d
squad sq_beam_emitter02
squad sq_beam_focus01
object o_laser2a
object o_laser2b
squad sq_ambush01
squad sq_ambush02
squad sq_ambush03
squad sq_ambush04
squad sq_ambush_cloud01
squad sq_ambush_cloud02
squad sq_ambush_cloud03
squad sq_ambush_cloud04
squad sq_ambush05
squad sq_ambush06
squad sq_ambush07
squad sq_ambush08
squad sq_ambush_cloud05
squad sq_ambush_cloud06
squad sq_ambush_cloud07
squad sq_ambush_cloud08
mission_marathon_titan_interact pf_placement_activate_laser
mission_marathon_titan_interact pf_placement_focus_laser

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

def raise_forge():
    o_solar_forge.create()
    o_ghost_scan_sphere.create()

def light_forge():
    o_solar_forge_spark.create()

def begin_activate():
    pf_placement_activate_laser.arm()
    begin_lasers1()

def activate_used():
    return pf_placement_activate_laser.used()

def begin_focus():
    pf_placement_focus_laser.arm()
    begin_lasers2()

def focus_used():
    return pf_placement_focus_laser.used()

def begin_lasers1():
    sc_lasers1.wake()

script sc_lasers1():
    place_squads([sq_beam_emitter01], [])
    sleep_until(squads_dead([sq_beam_emitter01], []))
    o_laser1a.create()
    o_laser1b.create()
    o_laser1c.create()
    o_laser1d.create()
    lasers1_done = true

def lasers1_cleared():
    return lasers1_done

def begin_lasers2():
    sc_lasers2.wake()

script sc_lasers2():
    place_squads([sq_beam_emitter02, sq_beam_focus01], [])
    sleep_until(squads_dead([sq_beam_emitter02, sq_beam_focus01], []))
    o_laser2a.create()
    o_laser2b.create()
    lasers2_done = true

def lasers2_cleared():
    return lasers2_done

def begin_ambush():
    sc_ambush.wake()

script sc_ambush():
    place_squads([sq_ambush01, sq_ambush02, sq_ambush03, sq_ambush04, sq_ambush_cloud01, sq_ambush_cloud02, sq_ambush_cloud03, sq_ambush_cloud04], [])
    sleep_until(squads_dead([sq_ambush01, sq_ambush02, sq_ambush03, sq_ambush04, sq_ambush_cloud01, sq_ambush_cloud02, sq_ambush_cloud03, sq_ambush_cloud04], []))
    place_squads([sq_ambush05, sq_ambush06, sq_ambush07, sq_ambush08, sq_ambush_cloud05, sq_ambush_cloud06, sq_ambush_cloud07, sq_ambush_cloud08], [])
    sleep_until(squads_dead([sq_ambush05, sq_ambush06, sq_ambush07, sq_ambush08, sq_ambush_cloud05, sq_ambush_cloud06, sq_ambush_cloud07, sq_ambush_cloud08], []))
    ambush_done = true

def ambush_cleared():
    return ambush_done
