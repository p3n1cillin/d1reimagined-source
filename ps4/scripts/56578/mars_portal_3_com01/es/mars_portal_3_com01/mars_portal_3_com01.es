# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mars_portal_3_com01\mars_portal_3_com01.es
#
# The Undying Mind, the Taken King's rework of the strike (world mars_portal_3_com01; activity 77
# and the playlist and Nightfall activities that name the same world). The root
# starts nothing of its own: it declares the six phase rows of its bundle in the
# order they are played, and each phase is the mission file beside it. Authored for
# this project from the row names of the content export alone: there is no live
# capture for this world and none of our own script for a base world, so the order
# is read from the phase rows' names and their members, nothing more (see the README
# beside the scripts). It is not Bungie's script.
#
#   mars_portal_3_com01_mission1.esp  phase_hypogeum         the way to the gate
#   mars_portal_3_com01_mission2.esp  phase_lowergarden      the lower garden and the way up
#   mars_portal_3_com01_mission3.esp  phase_uppergarden      the upper garden's way to its gate
#   mars_portal_3_com01_mission4.esp  phase_upper_uppergarden the exterior, the cyclops, the interior and the necromancer
#   mars_portal_3_com01_mission5.esp  phase_boss             the Hypogeum's boss
#   mars_portal_3_com01_mission6.esp  phase_end              the end of the strike
#
# The encounters are enc_<region>_portal3_com01.es, each in the bundle whose group id is
# the FNV-1 of its own file name.
@activity_bundle("mars_portal3_activity_com01")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes:
# hypogeum is slice set 88, lowergarden 104, uppergarden 200). The start region is
# the region of the first phase (inferred: the activity table's start for this
# world is a stand-in).
@activity("mars_portal_3_com01")
@start_slice("hypogeum", "phase_hypogeum")
@phase("phase_hypogeum", "hypogeum")
@phase("phase_lowergarden", "lowergarden")
@phase("phase_uppergarden", "uppergarden")
@phase("phase_upper_uppergarden", "uppergarden")
@phase("phase_boss", "hypogeum")
@phase("phase_end", "hypogeum")

mars_portal_3_com01_mission1 phase_hypogeum
mars_portal_3_com01_mission2 phase_lowergarden
mars_portal_3_com01_mission3 phase_uppergarden
mars_portal_3_com01_mission4 phase_upper_uppergarden
mars_portal_3_com01_mission5 phase_boss
mars_portal_3_com01_mission6 phase_end

@startup()
script ss_mars_portal_3_com01():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
