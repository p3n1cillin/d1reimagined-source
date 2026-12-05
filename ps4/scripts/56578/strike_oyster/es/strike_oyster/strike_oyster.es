# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_oyster\strike_oyster.es
#
# The Shadow Thief (world strike_oyster; activity 555 and the weekly, nightfall and playlist
# strike activities that name the same world: 556, 557, 564, 567, 649). The root starts nothing of
# its own: it declares the eight phase rows of its bundle (named strike_oyster: the FNV-1 of that
# name is the bundle's group id) in the order they are played, and each phase is the mission file
# beside it. Authored for this project from the rows of the content export. The phase rows are
# named for what they hold and carry no number. There is no capture of this reworked strike
# itself; the live capture (Xbox 360, build 51539) of the original world of the strike,
# strike_vampire, shows the same order and the start in slice set 24, which is applied here by
# analogy (label: capture of the original world, applied by analogy; the Taken King rework may
# differ). The order read from the rows and agreeing with it is: the launch tubes first (the only
# phase with a launch-tubes location row and the world's start), the throne and its ketch, then
# the moon bay in the order eye, pre-tank, tank, chase, boss, with the end phase last. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
#
#   strike_oyster_mission1.esp  phase_launchtubes_main   the launch tubes: the gateway, the court and the bowl
#   strike_oyster_mission2.esp  phase_moonthrone_main    the throne: to the ketch, the boss and his guard
#   strike_oyster_mission3.esp  phase_moonbay_eye        the moon bay: to the eye, its guard and its boss
#   strike_oyster_mission4.esp  phase_moonbay_pretank    the moon bay: to the bay, the hall and the overlook
#   strike_oyster_mission5.esp  phase_moonbay_tank       the moon bay: kill the tank
#   strike_oyster_mission6.esp  phase_moonbay_chase      the moon bay: the chase to the depot
#   strike_oyster_mission7.esp  phase_moonbay_boss       the moon bay: kill the bay's boss
#   strike_oyster_mission8.esp  phase_moonbay_end        the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_oyster")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: launchtubes is
# slice set 24, moonthrone 64, moonbay 56). The start is the launch tubes (24), which the activity
# table also names (as a stand-in, the first private slice set; here it is the region of the first
# phase, so the two agree). Each phase's region is the region of the location row it holds
# (phase_launchtubes_main, phase_moonthrone_main, phase_moonbay_tank, phase_moonbay_boss) or,
# where it holds none, the region of the moon bay that its name carries (inferred).
@activity("strike_oyster")
@start_slice("launchtubes", "phase_launchtubes_main")
@phase("phase_launchtubes_main", "launchtubes")
@phase("phase_moonthrone_main", "moonthrone")
@phase("phase_moonbay_eye", "moonbay")
@phase("phase_moonbay_pretank", "moonbay")
@phase("phase_moonbay_tank", "moonbay")
@phase("phase_moonbay_chase", "moonbay")
@phase("phase_moonbay_boss", "moonbay")
@phase("phase_moonbay_end", "moonbay")

strike_oyster_mission1 phase_launchtubes_main
strike_oyster_mission2 phase_moonthrone_main
strike_oyster_mission3 phase_moonbay_eye
strike_oyster_mission4 phase_moonbay_pretank
strike_oyster_mission5 phase_moonbay_tank
strike_oyster_mission6 phase_moonbay_chase
strike_oyster_mission7 phase_moonbay_boss
strike_oyster_mission8 phase_moonbay_end

@startup()
script ss_strike_oyster():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
