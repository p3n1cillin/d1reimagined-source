# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_2\mars_portal_2\enc_gatehouse_portal2.es
#
# The gatehouse cave: the encounter of phase00_mesa_garage, in the bundle
# enc_gatehouse_portal2 (slice set 72). Fifteen Cabal squads in six areas (the entry's
# left and centre, the platform's centre and left, the exit's centre and back; one
# squad carries three legionary members) and the door of the Mesa gatehouse.
# Authored from the row names; the order is ours. Not written: the two reinforcement
# volumes (tv_cave_center_reinf, tv_cave_exit_reinf: no trigger or monitor row), the
# AI objective and the squad groups (the rows list no children).

@activity_bundle("enc_gatehouse_portal2")
bool cave_done = false
object o_mesa_gatehouse_door
squad sq_cave_entry_left_anchor
squad sq_cave_entry_left_support1
squad sq_cave_entry_center_anchor
squad sq_cave_entry_center_support1
squad sq_cave_entry_center_support2
squad sq_cave_platform_center_anchor
squad sq_cave_platform_center_support1
squad sq_cave_platform_center_support2
squad sq_cave_platform_left_anchor
squad sq_cave_platform_left_support1
squad sq_cave_exit_center_anchor
squad sq_cave_exit_support1
squad sq_cave_exit_support2
squad sq_cave_exit_back_anchor
squad sq_cave_exit_back_support1

def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))

# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())

def begin_cave():
    o_mesa_gatehouse_door.create()
    sc_cave.wake()

script sc_cave():
    fight([sq_cave_entry_left_anchor, sq_cave_entry_left_support1])
    fight([sq_cave_entry_center_anchor, sq_cave_entry_center_support1, sq_cave_entry_center_support2])
    fight([sq_cave_platform_center_anchor, sq_cave_platform_center_support1, sq_cave_platform_center_support2])
    fight([sq_cave_platform_left_anchor, sq_cave_platform_left_support1])
    fight([sq_cave_exit_center_anchor, sq_cave_exit_support1, sq_cave_exit_support2])
    fight([sq_cave_exit_back_anchor, sq_cave_exit_back_support1])
    cave_done = true

def cave_cleared():
    return cave_done

def open_door():
    o_mesa_gatehouse_door.delete_object()
