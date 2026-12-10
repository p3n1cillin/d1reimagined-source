# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\pvp_city_defense_carbon\pvp_city_defense_carbon.es
#
# Shadows at Twilight (world pvp_city_defense_carbon; activity 226). The root starts nothing of
# its own: it declares the one phase row of its bundle (0x1b5f889f; no name was found for it, so
# the bundle is named by its group id) and the phase is the mission file beside it. Authored for
# this project from the rows of the content export. There is one live capture of this world (Xbox
# 360, build 51539); it backs only the world's identity and its start slice. No objective timeline
# was taken from it: the order of the phases, objectives and slices is inferred from the row names
# (the one phase, one objective and the eight numbered wells of light of its bundle); the way to
# confirm it is a lab run. Every objective order and squad assignment here is ours or inferred..
# It is not Bungie's script (see the README beside the scripts). The mission's dialogue and music
# sequences and checkpoints are not written.
#
#   pvp_city_defense_carbon_mission1.esp  carbon_phase00   the whole mission (the start and the end)
#
# The encounter is the mission's own bundle (served in the world's one slice set); no name was
# found for it, so it is a file named for its group id. It holds eight wells of light, the
# darkness objective and the Taken effect device, and the world has no squads. Which wells come in
# which order is ours (inferred from their numbers; see the README).

@activity_bundle(0x1b5f889f)
# The region is the slice set's own (FNV-1 of pvp_city_defense equals the region hash of slice set
# 0, the world's only slice set). The live capture (Xbox 360, build 51539) shows the same one
# slice as the start.
# slices: the one slice set of the world; the live capture (Xbox 360, build 51539) shows it as the start
@activity("pvp_city_defense_carbon")
@start_slice("pvp_city_defense", "carbon_phase00")
@phase("carbon_phase00", "pvp_city_defense")

pvp_city_defense_carbon_mission1 carbon_phase00

@startup()
script ss_pvp_city_defense_carbon():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
