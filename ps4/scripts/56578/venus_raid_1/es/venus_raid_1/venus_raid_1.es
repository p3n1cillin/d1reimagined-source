# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\venus_raid_1\venus_raid_1.es
#
# The Vault of Glass (world venus_raid_1; activities 12, 13, 14, 619 and 623).
# The root starts nothing of its own: it declares the ten phase rows of its
# bundle in the order the raid is played, and each phase is the mission file
# beside it. Authored for this project from the row names of the content
# export, the order of the encounters in a live capture and the community's
# description of the D1 raid; it is not Bungie's script (see the README beside
# the scripts). The bundle lists the phases alphabetically; the order below is
# ours, read from the capture's trigger order, its hard-wipe windows and the
# bundle names.
#
# The phase bundle's own name is not known (it is not the FNV-1 of
# venus_raid_1 or of any name tried), so the root names it by its group id.
#
#   venus_raid_1_mission1.esp   landing_phase01  Opening the Vault (Waking Ruins)
#   venus_raid_1_mission2.esp   bridge_phase00   the corridor and the way to the bridge
#   venus_raid_1_mission3.esp   bridge_phase01   the Confluxes
#   venus_raid_1_mission4.esp   bridge_phase02   the Oracles
#   venus_raid_1_mission5.esp   bridge_phase03   the Templar
#   venus_raid_1_mission6.esp   pit_phase01      the walk to the Gorgons
#   venus_raid_1_mission7.esp   pit_phase00      the Gorgons' Labyrinth
#   venus_raid_1_mission8.esp   throne_phase00   the jump
#   venus_raid_1_mission9.esp   throne_phase01   the Gatekeepers (inferred, weak)
#   venus_raid_1_mission10.esp  throne_phase02   Atheon (inferred, weak)
#
# The encounters are enc_<region>_<kind>.es, each in the bundle whose group id
# is the FNV-1 of its own file name (the export's bundle names were recovered
# that way).

@activity_bundle(0x43E66B43)
# The regions are the slice sets' own (FNV-1 of the names equals the region
# hashes: warp_ruins is slice set 224, baby_ruins 16, raid_bridge 128,
# raid_pit 136, raid_throne 144). The content starts the raid in warp_ruins
# (224), as the live capture did, not in plaza (120).
@activity("venus_raid_1")
@start_slice("warp_ruins", "landing_phase01")
@phase("landing_phase01", "warp_ruins")
@phase("bridge_phase00", "baby_ruins")
@phase("bridge_phase01", "raid_bridge")
@phase("bridge_phase02", "raid_bridge")
@phase("bridge_phase03", "raid_bridge")
@phase("pit_phase01", "raid_pit")
@phase("pit_phase00", "raid_pit")
@phase("throne_phase00", "raid_throne")
@phase("throne_phase01", "raid_throne")
@phase("throne_phase02", "raid_throne")

venus_raid_1_mission1 landing_phase01
venus_raid_1_mission2 bridge_phase00
venus_raid_1_mission3 bridge_phase01
venus_raid_1_mission4 bridge_phase02
venus_raid_1_mission5 bridge_phase03
venus_raid_1_mission6 pit_phase01
venus_raid_1_mission7 pit_phase00
venus_raid_1_mission8 throne_phase00
venus_raid_1_mission9 throne_phase01
venus_raid_1_mission10 throne_phase02

@startup()
script ss_venus_raid_1():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
