# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\strike_dolphin_dlc03\strike_dolphin_dlc03.es
#
# The Will of Crota, the dlc03 world (world strike_dolphin_dlc03; activity 561 and the weekly,
# nightfall and playlist strike activities that name the same world: 562, 563, 566, 569, 651). The
# root starts nothing of its own: it declares the nine phase rows of its bundle (named
# strike_dolphin_dlc03: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export. The live capture (Xbox 360, build 51539) of the original world,
# cosmo_portal_2, is applied here by analogy only (label: capture of the original world, applied
# by analogy; the Taken King rework may differ), and there is no capture of this reworked world
# itself. Its rows follow the same shape as the project's own cosmo_portal_2 script (the objective
# rows are named obj_r1_s2_strike2_phase0N_mM in both, and the phases hold the same volumes: dome
# C's central console, the scan codes, the dialogue volumes, the awakening volume), and that world
# is read here as an analogy only, never as a capture of this one. The order is the number in the
# phase rows' names (phase00 to phase07); the transition phase phase03_trans is placed after
# phase03 (inferred, see the README: the original has no counterpart of it, so its place is
# unconfirmed). In the original, phase04's objective is active in the array (slice set 0) and the
# party then goes to the Hive dome (80), not back to dome C (72); phase04 here plays in dome C,
# which is open. It is not Bungie's script (see the README beside the scripts). The bundle lists
# the phases in no order.
#
#   strike_dolphin_dlc03_mission1.esp  phase00        the walk to dome C
#   strike_dolphin_dlc03_mission2.esp  phase01        the ground Fallen, upstairs, the central console
#   strike_dolphin_dlc03_mission3.esp  phase02        the scan codes, the door and the majors
#   strike_dolphin_dlc03_mission4.esp  phase03        the Fallen drops and the Hive array, then the way to the array
#   strike_dolphin_dlc03_mission5.esp  phase03_trans  the transition at the array
#   strike_dolphin_dlc03_mission6.esp  phase04        the last Fallen squad, the Hive trash, the way to the dome
#   strike_dolphin_dlc03_mission7.esp  phase05        the Hive dome: the ground and the hillside
#   strike_dolphin_dlc03_mission8.esp  phase06        the witch, her doppelgangers and the last boss
#   strike_dolphin_dlc03_mission9.esp  phase07        the end of the strike
#
# The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of
# the file name is the bundle's group id; the export's bundle names were recovered that way).

@activity_bundle("strike_dolphin_dlc03")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: dry_sea is
# slice set 88, dome_c 72, dome_hive 80, array 0). The start is dry_sea (88), a reading of ours by
# the analogy of cosmo_portal_2: phase00's objective goes to dome C and the party has to start
# outside it. The activity table's own start for this world is a stand-in (the first private slice
# set, array, 0), which is the region of phase03_trans here; the start here replaces it and has
# not been checked. Which phases play in dome C and whether phase04 already plays in the Hive dome
# are inferred from what their rows are named.
@activity("strike_dolphin_dlc03")
@start_slice("dry_sea", "phase00")
@phase("phase00", "dry_sea")
@phase("phase01", "dome_c")
@phase("phase02", "dome_c")
@phase("phase03", "dome_c")
@phase("phase03_trans", "array")
@phase("phase04", "dome_c")
@phase("phase05", "dome_hive")
@phase("phase06", "dome_hive")
@phase("phase07", "dome_hive")

strike_dolphin_dlc03_mission1 phase00
strike_dolphin_dlc03_mission2 phase01
strike_dolphin_dlc03_mission3 phase02
strike_dolphin_dlc03_mission4 phase03
strike_dolphin_dlc03_mission5 phase03_trans
strike_dolphin_dlc03_mission6 phase04
strike_dolphin_dlc03_mission7 phase05
strike_dolphin_dlc03_mission8 phase06
strike_dolphin_dlc03_mission9 phase07

@startup()
script ss_strike_dolphin_dlc03():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
