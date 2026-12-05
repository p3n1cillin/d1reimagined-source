// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the two story-mission specs share: the interaction class (an object, its filter and an interactable bound to
// the object), written for rows named <instance>._object and <instance>._object_filter.
import { HDR, comment } from "../strike-gen/lib.mjs";

export const INTERACT_CLASS = (world, what) => `${HDR.trim()}
#
# es\\${world}\\${world}_interact.esu
#
${comment(`An interaction as the bundle keeps it (rows <name>._object and <name>._object_filter): an object with an interactable bound to it, used once a player has used it. ${what} What using it does in the world (a door, a panel, a console) is not written. Our name for the class.`)}

object _object
object_filter _object_filter
interactable _use

def user_import():
    _use.import_only_bind(_object)

def arm():
    _object.create()
    _use.enable_all_players()

def used():
    return _use.is_active()
`;
