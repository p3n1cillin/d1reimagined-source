# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1\enc_raid_blocks.es
#
# The jump: the encounter of throne_phase00, in the bundle enc_raid_blocks.
# Eight timed blocks, six alternates and two fakes, nine hard-mode push
# devices (not written) and the two triggers at the chasm's edge. Authored from
# the row names and the community's description of the D1 raid (Destinypedia,
# unverified): standing on a platform spawns the next, the far doorway ends
# it. The rows have no monitor on a block, so the host raises them in order,
# the second route's blocks (_alt) when its trigger is crossed, with an
# open-value gap of three seconds between blocks (ours), and the fakes with
# the first of the second route. The capture reports pt_chasm 6 s after the
# party enters raid_throne.

@activity_bundle("enc_raid_blocks")
static_array<venus_raid_1_timed_block, 8> venus_raid_timed_block
static_array<venus_raid_1_timed_block, 6> venus_raid_timed_block_alt
venus_raid_1_timed_block venus_raid_timed_block_fake0
venus_raid_1_timed_block venus_raid_timed_block_fake1
trigger_volume tv_chasm
player_trigger pt_chasm bind(tv_chasm)
trigger_volume tv_chasm_alt
player_trigger pt_chasm_alt bind(tv_chasm_alt)
# open value: the gap between one block and the next
int block_gap = 3
bool jump_done = false

def begin():
    sc_jump.wake()
    sc_alt.wake()

script sc_jump():
    sleep_until(pt_chasm.is_triggered())
    for i in range(0, 8):
        venus_raid_timed_block[i].raise()
        sleep(block_gap)
    jump_done = true

script sc_alt():
    sleep_until(pt_chasm_alt.is_triggered())
    venus_raid_timed_block_fake0.raise()
    venus_raid_timed_block_fake1.raise()
    for i in range(0, 6):
        venus_raid_timed_block_alt[i].raise()
        sleep(block_gap)

def cleared():
    return jump_done
