# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\moon_raid_1\moon_raid_1.es
#
# Crota's End (world moon_raid_1; activities 15, 16, 620 and 624). The root
# starts nothing of its own: it declares the six phase rows of its bundle
# (4172849269 is fnv1("moon_raid_1")) in the order the raid is played, and each
# phase is the mission file beside it. Authored for this project from the row
# names of the content export, the order of the encounters in a live capture
# and the community's description of the D1 raid; it is not Bungie's script
# (see the README beside the scripts). The order of the phases is ours: the
# bundle lists them alphabetically, and the capture's trigger order and the
# bundle names agree with it.
#
#   moon_raid_1_mission1.esp  raid1_hellmouth_descent_phase  the Hellmouth
#   moon_raid_1_mission2.esp  raid1_abyss_maze_phase         the Abyss
#   moon_raid_1_mission3.esp  raid1_lens_bridge_phase        the Bridge
#   moon_raid_1_mission4.esp  raid1_lens_hall_phase          the hall after it
#   moon_raid_1_mission5.esp  raid1_lens_council_phase       Ir Yut's hall (inferred)
#   moon_raid_1_mission6.esp  raid1_lens_finale_phase        Crota's hall (inferred)
#
# The encounters are raid1_<name>.es, each in the bundle of the same name (the
# bundle hashes are fnv1 of those names).

@activity_bundle("moon_raid_1")
# The regions are the slice sets' own (fnv1 of the names matched the export's
# region hashes: abyss is slice set 0, hellmouth_raid 16, lens 32). The Abyss
# bundle only loads in slice set 0, so its phase is written in abyss; the live
# capture's client never reported that slice set (README, open items).
@activity("moon_raid_1")
@start_slice("hellmouth_raid", "raid1_hellmouth_descent_phase")
@phase("raid1_hellmouth_descent_phase", "hellmouth_raid")
@phase("raid1_abyss_maze_phase", "abyss")
@phase("raid1_lens_bridge_phase", "lens")
@phase("raid1_lens_hall_phase", "lens")
@phase("raid1_lens_council_phase", "lens")
@phase("raid1_lens_finale_phase", "lens")

moon_raid_1_mission1 raid1_hellmouth_descent_phase
moon_raid_1_mission2 raid1_abyss_maze_phase
moon_raid_1_mission3 raid1_lens_bridge_phase
moon_raid_1_mission4 raid1_lens_hall_phase
moon_raid_1_mission5 raid1_lens_council_phase
moon_raid_1_mission6 raid1_lens_finale_phase

@startup()
script ss_moon_raid_1():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
