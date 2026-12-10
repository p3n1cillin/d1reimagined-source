// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Regenerates the scripts and READMEs of the story missions, Shrine of Oryx (act_moon_m6_reactor), The Archive
// (act_venus_m05_vault), The Sword of Crota (act_moon_m4_uppercitadel), Ishtar Collective (act_venus_m02_southern_tides),
// Scourge of Winter (act_venus_m06_ketch) and The Buried City (act_mars_m03_penthouse), with the strike generator's
// builder (tools/strike-gen/build.mjs).
//   D1_BUNDLES_DIR=<export> node tools/story-gen/gen.mjs     (or the export folder as the first argument)
import { build } from "../strike-gen/build.mjs";
import { spec as archive } from "./archive.mjs";
import { spec as buried } from "./buried.mjs";
import { spec as ishtar } from "./ishtar.mjs";
import { spec as ketch } from "./ketch.mjs";
import { spec as oryx } from "./oryx.mjs";
import { batch2 } from "./batch2.mjs";
import { batch3 } from "./batch3.mjs";
import { batch4 } from "./batch4.mjs";
import { batch5 } from "./batch5.mjs";
import { batch6 } from "./batch6.mjs";
import { batch7 } from "./batch7.mjs";
import { batch8 } from "./batch8.mjs";
import { batch9 } from "./batch9.mjs";
import { batch10 } from "./batch10.mjs";
import { batch11 } from "./batch11.mjs";
import { batch12 } from "./batch12.mjs";
import { batch13 } from "./batch13.mjs";
import { batch14 } from "./batch14.mjs";
import { spec as sword } from "./sword.mjs";
import { readmes } from "./readme.mjs";

const stats = { act_moon_m6_reactor: build(oryx), act_venus_m05_vault: build(archive) };
for (const s of [sword, ishtar, ketch, buried]) stats[s.world] = build(s);
readmes();
Object.assign(stats, batch2(), batch3(), batch4(), batch5(), batch6(), batch7(), batch8(), batch9(), batch10(), batch11(), batch12(), batch13(), batch14());
console.log(JSON.stringify(stats));
