# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_bridge.es
#
# The bridge's head: the encounter of bridge_phase00, in the bundle
# enc_raid_bridge. A door, the Vex chest on the way, eighteen pieces of
# scenery, and (not written) the hard-mode blocks, the nine to_bridge triggers
# and the bridge's kill volumes. Authored from the row names; that the door
# shuts the way until the party reaches the head is our reading.

@activity_bundle("enc_raid_bridge")
object o_raid_bridge_door
object treasure_chest_vex_1
static_array<object, 18> dynamic_object_candy

def begin():
    for i in range(0, 18):
        dynamic_object_candy[i].create()
    o_raid_bridge_door.create()

def open_door():
    o_raid_bridge_door.delete_object()
    treasure_chest_vex_1.create()
