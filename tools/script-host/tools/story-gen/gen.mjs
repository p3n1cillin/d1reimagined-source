// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Regenerates the scripts and READMEs of the two story missions, Shrine of Oryx (act_moon_m6_reactor) and The Archive
// (act_venus_m05_vault), with the strike generator's builder (tools/strike-gen/build.mjs).
//   D1_BUNDLES_DIR=<export> node tools/story-gen/gen.mjs     (or the export folder as the first argument)
import { build } from "../strike-gen/build.mjs";
import { spec as archive } from "./archive.mjs";
import { spec as oryx } from "./oryx.mjs";
import { batch2 } from "./batch2.mjs";
import { readmes } from "./readme.mjs";

const stats = { act_moon_m6_reactor: build(oryx), act_venus_m05_vault: build(archive) };
readmes();
Object.assign(stats, batch2());
console.log(JSON.stringify(stats));
