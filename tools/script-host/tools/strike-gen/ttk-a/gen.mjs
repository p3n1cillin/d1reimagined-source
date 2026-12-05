// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Regenerates the script folders of strike_pandora, strike_reliquary, strike_overlord and
// strike_kingpin (ps4/scripts/56578/<world>/es/...) from the content export. The READMEs are
// written by hand and are not generated.
//
//   node gen.mjs [--bundles <export folder>] [--out <ps4/scripts/56578>]
//
// --bundles defaults to D1_BUNDLES_DIR (the folder holding strike_<name>.json). --out
// defaults to the repository's ps4/scripts/56578. Offline; reads the private export, writes
// only scripts that carry row names and group ids.

const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  if (args[i] === "--bundles") process.env.D1_BUNDLES_DIR = args[i + 1];
  else if (args[i] === "--out") process.env.D1_STRIKE_GEN_OUT = args[i + 1];
  else throw new Error("unknown argument " + args[i]);
}
if (!process.env.D1_BUNDLES_DIR) throw new Error("set D1_BUNDLES_DIR or pass --bundles <export folder>");
for (const world of ["pandora", "reliquary", "overlord", "kingpin"]) {
  await import("./" + world + ".mjs");
}
console.log("regenerated the four strike folders");
