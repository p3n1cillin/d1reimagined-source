# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\raid_epiphany\raid_epiphany.es
#
# King's Fall (world raid_epiphany; activities 160, 161, 621 and 625). The
# root starts nothing of its own: it declares the nine phase rows of its
# bundle (2897107434 is fnv1("raid_epiphany")) in the order the raid is played,
# and each phase is the mission file beside it. Authored for this project from
# the row names of the content export and the community's description of the
# D1 raid; it is not Bungie's script (see the README beside the scripts).
#
#   raid_epiphany_mission1.esp  ring_of_blood_phase  Hall of Souls
#   raid_epiphany_mission2.esp  platforming_phase    the Hive ship jumps
#   raid_epiphany_mission3.esp  control_phase        Totems
#   raid_epiphany_mission4.esp  knight_boss_phase    Warpriest
#   raid_epiphany_mission5.esp  chamber_phase        Golgoroth's maze
#   raid_epiphany_mission6.esp  ogre_boss_phase      Golgoroth
#   raid_epiphany_mission7.esp  traps_phase          Transept
#   raid_epiphany_mission8.esp  scepter_phase        Daughters of Oryx
#   raid_epiphany_mission9.esp  oryx_boss_phase      Oryx
#
# The encounters are raid_epiphany_<name>.es, each in the bundle whose hash is
# fnv1 of its own file name (the export's bundle names were recovered that way).

@activity_bundle("raid_epiphany")
# Each region is the slice set's region hash from the export (slice set 72,
# 16, 64, 32, 144 and 120); their names were never cracked. A phase plays in
# the slice set whose bundles hold its encounter.
@activity("raid_epiphany")
@start_slice(0xE1C5A72C, "ring_of_blood_phase")
@phase("ring_of_blood_phase", 0xE1C5A72C)
@phase("platforming_phase", 0x186E3E3A)
@phase("control_phase", 0xBEAE5E70)
@phase("knight_boss_phase", 0xBEAE5E70)
@phase("chamber_phase", 0x7729CB0A)
@phase("ogre_boss_phase", 0x7729CB0A)
@phase("traps_phase", 0xE260019B)
@phase("scepter_phase", 0x1AC5D359)
@phase("oryx_boss_phase", 0x1AC5D359)

raid_epiphany_mission1 ring_of_blood_phase
raid_epiphany_mission2 platforming_phase
raid_epiphany_mission3 control_phase
raid_epiphany_mission4 knight_boss_phase
raid_epiphany_mission5 chamber_phase
raid_epiphany_mission6 ogre_boss_phase
raid_epiphany_mission7 traps_phase
raid_epiphany_mission8 scepter_phase
raid_epiphany_mission9 oryx_boss_phase

@startup()
script ss_raid_epiphany():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
