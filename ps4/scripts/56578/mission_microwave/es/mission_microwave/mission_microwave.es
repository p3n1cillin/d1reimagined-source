# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\mission_microwave\mission_microwave.es
#
# Fear's Embrace (world mission_microwave; activities 250, 251 and 252, which share the world).
# The root starts nothing of its own: it declares the three phase rows of its bundle (named
# mission_microwave: the FNV-1 of that name is the bundle's group id) in the order they are
# played, and each phase is the mission file beside it. Authored for this project from the rows of
# the content export. There is one live capture of this world (Xbox 360, build 51539); it backs
# only the world's identity and its start slice. No objective timeline was taken from it: the
# order of the phases, objectives and slices is inferred from the row names (the phase names say
# airfield, base entrance and base boss, the encounters are lettered a to d and then the boss, and
# the two bundles of squads are served in the airfield and base slice sets); the way to confirm it
# is a lab run. Every objective order and squad assignment here is ours or inferred.. It is not
# Bungie's script (see the README beside the scripts). The bundle lists the phases in no order.
# The mission's dialogue and music sequences and checkpoints are not written.
#
#   mission_microwave_mission1.esp  airfield_phase           the airfield (the start)
#   mission_microwave_mission2.esp  base_entrance_phase      kill the Taken at the base entrance
#   mission_microwave_mission3.esp  base_boss_phase          kill the shade (inferred last)
#
# The encounters are the mission's own bundles (served in slice sets 0 and 8; the other slice sets
# serve the phase bundle only); no name was found for either, so each is a file named for its
# group id. Which phase and objective a squad belongs to is ours (inferred from the row names; see
# the README). The sequence rows of the phase bundle (dialogue and music) are not written.

@activity_bundle("mission_microwave")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: airfield is
# slice set 0, base slice set 8 and impactsite slice set 16; slice set 24's name was not found).
# The world's table starts in slice set 0, which is where the script starts; the live capture
# (Xbox 360, build 51539) shows the party start in slice set 8 (base), a known difference left as
# it is (the world table is not changed here, see the README).
# slices: inferred from the row names; the live capture (Xbox 360, build 51539) shows slice set 8 as the start (see the README); test targets, not constants
@activity("mission_microwave")
@start_slice("airfield", "airfield_phase")
@phase("airfield_phase", "airfield")
@phase("base_entrance_phase", "base")
@phase("base_boss_phase", "base")

mission_microwave_mission1 airfield_phase
mission_microwave_mission2 base_entrance_phase
mission_microwave_mission3 base_boss_phase

@startup()
script ss_mission_microwave():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
