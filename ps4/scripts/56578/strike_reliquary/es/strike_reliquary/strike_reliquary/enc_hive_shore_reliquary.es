# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_reliquary\strike_reliquary\enc_hive_shore_reliquary.es
#
# The Hive shore: the encounter of warsat_hiveshore and goto_hiveshore, in the bundle whose
# group id is 0x3e36929d (slice set 120, region hive_shore; its name was not found, so the file
# name is ours and the bundle is written as its hash). The war satellite's three waves (the
# squads named sq_warsat_wave1 to 3 with their anchors, two cutters and a skiff), and the pod
# door (o_pod_door, with the volume pt_door_entry) the party opens to leave. The bundle holds a
# Taken and a Fallen variant of each wave (sq_taken_warsat_*, sq_fallen_warsat_*) and a private
# countdown prefab: only the unprefixed squads are placed, which of the three the strike plays
# is open. Authored from the row names; the order inside a wave is ours. Not written: the
# countdown prefab (its sequences, its monitor and its cover objects), the blight prefabs, the
# Taken mines, the ammo crates and the fx object.

@activity_bundle(0x3E36929D)
bool warsat_done = false
object o_pod_door
squad sq_warsat_wave1
squad sq_warsat_wave1_anchor
squad sq_warsat_wave1_1
squad sq_warsat_wave1_anchor_1
squad sq_warsat_wave1_2
squad sq_warsat_wave1_anchor_2
squad sq_warsat_wave2
squad sq_warsat_wave2_anchor
squad sq_warsat_wave2_1
squad sq_warsat_wave2_anchor_1
squad sq_warsat_wave2_2
squad sq_warsat_wave2_anchor_2
squad sq_warsat_wave3
squad sq_warsat_wave3_anchor
squad sq_warsat_wave3_1
squad sq_warsat_wave3_anchor_1
squad sq_warsat_wave3_anchor_1_named
squad sq_warsat_wave3_2
squad sq_warsat_wave3_anchor_2
squad sq_warsat_cutter
squad sq_warsat_cutter_1
squad sq_warsat_skiff
trigger_volume tv_door_entry
player_trigger pt_door_entry bind(tv_door_entry)
interactable _pod_use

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

def user_import():
    _pod_use.import_only_bind(o_pod_door)

def begin_warsat():
    sc_warsat.wake()

script sc_warsat():
    fight([sq_warsat_wave1, sq_warsat_wave1_anchor, sq_warsat_wave1_1, sq_warsat_wave1_anchor_1, sq_warsat_wave1_2, sq_warsat_wave1_anchor_2])
    fight([sq_warsat_wave2, sq_warsat_wave2_anchor, sq_warsat_wave2_1, sq_warsat_wave2_anchor_1, sq_warsat_wave2_2, sq_warsat_wave2_anchor_2, sq_warsat_cutter, sq_warsat_cutter_1])
    fight([sq_warsat_wave3, sq_warsat_wave3_anchor, sq_warsat_wave3_1, sq_warsat_wave3_anchor_1, sq_warsat_wave3_anchor_1_named, sq_warsat_wave3_2, sq_warsat_wave3_anchor_2, sq_warsat_skiff])
    warsat_done = true

def warsat_cleared():
    return warsat_done

def at_door():
    return pt_door_entry.is_triggered()

def arm_door():
    o_pod_door.create()
    _pod_use.enable_all_players()

def door_used():
    return _pod_use.is_active()
