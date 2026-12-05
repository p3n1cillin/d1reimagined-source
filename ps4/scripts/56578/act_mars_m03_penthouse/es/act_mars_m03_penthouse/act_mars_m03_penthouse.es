# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
# SPDX-License-Identifier: GPL-2.0-or-later
#
# es\act_mars_m03_penthouse\act_mars_m03_penthouse.es
#
# The Buried City (world act_mars_m03_penthouse; activity 198 and the activities that name the
# same world). The root starts nothing of its own: it declares the eight phase rows of its bundle
# (named act_mars_m03_penthouse: the FNV-1 of that name is the bundle's group id) in the order
# they are played, and each phase is the mission file beside it. Authored for this project from
# the rows of the content export; the start slice, the objective order and the slice sequence come
# from the live capture (Xbox 360, build 51539) of this same world (provenance label capture);
# every phase row carries an objective in the capture's order, the last one
# (phase_m03_penthouse_close) ends the mission by our choice; the flow inside a phase is read from
# row names and is ours or inferred wherever it says so. It is not Bungie's script (see the README
# beside the scripts). The bundle lists the phases in no order. The mission's dialogue and music
# sequences, its cinematics and checkpoints are not written.
#
#   act_mars_m03_penthouse_mission1.esp  phase_m03_downtown_goto          go to downtown
#   act_mars_m03_penthouse_mission2.esp  phase_m03_downtown               trigger, interact
#   act_mars_m03_penthouse_mission3.esp  phase_m03_atrium_goto            go to the atrium
#   act_mars_m03_penthouse_mission4.esp  phase_m03_atrium                 the atrium
#   act_mars_m03_penthouse_mission5.esp  phase_m03_penthouse_goto         go to the penthouse
#   act_mars_m03_penthouse_mission6.esp  phase_m03_penthouse              the penthouse's rooms
#   act_mars_m03_penthouse_mission7.esp  phase_m03_penthouse_darkness     the last room, the major
#   act_mars_m03_penthouse_mission8.esp  phase_m03_penthouse_close        interact, the end
#
# The encounters are the mission's own bundles, each in the file named for its bundle (the FNV-1
# of the file name is the bundle's group id; the names were recovered by hashing candidates
# against the export's group ids, see the README).

@activity_bundle("act_mars_m03_penthouse")
# The regions are the slice sets' own (FNV-1 of the names equals the region hashes: plains is
# slice set 144, downtown 48, atrium 0, penthouse 136). The live capture (Xbox 360, build 51539;
# label capture) shows the party start in slice 144 (agreeing with the activity table) and move
# 144, 48, then slice 0 for the atrium and office stretch (the capture reads 0; that this is the
# atrium is inferred from the region name matching slice set 0 and the encounter bundle
# enc_atrium_m03 being in it) and 136. A phase's region here is the slice its own name carries,
# the first phase the start slice. The capture is of one run: it gives the order and the slices,
# not timings, and no timing is taken from it.
# slices: one run of the live capture (Xbox 360, build 51539); test targets, not constants
@activity("act_mars_m03_penthouse")
@start_slice("plains", "phase_m03_downtown_goto")
@phase("phase_m03_downtown_goto", "plains")
@phase("phase_m03_downtown", "downtown")
@phase("phase_m03_atrium_goto", "atrium")
@phase("phase_m03_atrium", "atrium")
@phase("phase_m03_penthouse_goto", "penthouse")
@phase("phase_m03_penthouse", "penthouse")
@phase("phase_m03_penthouse_darkness", "penthouse")
@phase("phase_m03_penthouse_close", "penthouse")

act_mars_m03_penthouse_mission1 phase_m03_downtown_goto
act_mars_m03_penthouse_mission2 phase_m03_downtown
act_mars_m03_penthouse_mission3 phase_m03_atrium_goto
act_mars_m03_penthouse_mission4 phase_m03_atrium
act_mars_m03_penthouse_mission5 phase_m03_penthouse_goto
act_mars_m03_penthouse_mission6 phase_m03_penthouse
act_mars_m03_penthouse_mission7 phase_m03_penthouse_darkness
act_mars_m03_penthouse_mission8 phase_m03_penthouse_close

@startup()
script ss_act_mars_m03_penthouse():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
