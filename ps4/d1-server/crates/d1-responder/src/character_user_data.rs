// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! `D1_CHARACTER_USER_DATA`: keep what the client saves with investment message 702 and serve it
//! back in the profile.
//!
//! D1: the character's counterpart of [`crate::account_user_data`] (701). The client sends 702 while
//! a character is played. Its request (tag `0x808016cf`, 2,592 bytes) holds one struct,
//! `0x8080193c`, at field 0: the character's user data (what the inventory screens remember, such as
//! the items already looked at). The same type is field [7] of the character data `0x80801714`
//! (offset 11,328), which is field 0 of the profile `0x80801743` at offset 0, so it sits at
//! +11,328 in the decoded profile object. The profile is served as a full re-encode of that object,
//! so before this the field went out present and zero at every sign-in: the client then took every
//! item as unseen again (the green "new" marks on gear already inspected).
//!
//! The image is stored opaque on the character in the player store and written into the profile
//! object at sign-on (the object is re-encoded there), and into the live object when one is held,
//! so a profile push in the session carries it too.
//!
//! ⚠ Build 56578 values: `ps4/fixtures/56578/rtti/services.tsv` row 702, `schemas.tsv`, `fields.tsv`.
//! [`check_schemas`] compares them with the loaded schemas and refuses (one warning) on a mismatch.

use d1_rsat::{Decoder, Schemas};
use std::collections::BTreeSet;
use std::sync::Mutex;
use tracing::{debug, warn};

/// The 702 request (services.tsv row 702: `0x808016cf`, 2,592 bytes, `f0@0x0:0x8080193c`).
pub const REQUEST_TAG: u32 = 0x8080_16cf;
/// The character user data struct (schemas.tsv `0x8080193c`, 2,592 bytes).
pub const IMAGE_TAG: u32 = 0x8080_193c;
pub const IMAGE_LEN: usize = 2592;
/// The character data (fields.tsv `0x80801714`) and its field holding the image.
pub const CHARACTER_TAG: u32 = 0x8080_1714;
pub const CHARACTER_FIELD: usize = 7;
/// Field [7]'s offset in `0x80801714`, which is at +0 of the profile object `0x80801743`.
pub const PROFILE_OFFSET: usize = 11_328;
/// The profile object.
pub const PROFILE_TAG: u32 = 0x8080_1743;

#[cfg(test)]
thread_local! {
    static FORCE: std::cell::Cell<Option<bool>> = const { std::cell::Cell::new(None) };
}

/// The knob: unset, empty or `0` is off.
pub fn enabled() -> bool {
    #[cfg(test)]
    if let Some(v) = FORCE.with(std::cell::Cell::get) {
        return v;
    }
    std::env::var("D1_CHARACTER_USER_DATA").map(|v| !matches!(v.trim(), "" | "0")).unwrap_or(false)
}

/// Warn once per distinct cause, then only debug-log it (702 comes often).
fn warn_once(cause: &str, msg: String) {
    static SEEN: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
    if SEEN.lock().map(|mut s| s.insert(cause.to_string())).unwrap_or(true) {
        warn!("{msg}");
    } else {
        debug!("{msg}");
    }
}

/// The schemas this module's constants were read for (build 56578).
fn check_schemas() -> anyhow::Result<&'static Schemas> {
    let s = d1_rsat::schemas()?;
    let image = s.get(IMAGE_TAG)?;
    anyhow::ensure!(image.struct_size as usize == IMAGE_LEN, "{IMAGE_TAG:#010x} is {} bytes in this build, not the {IMAGE_LEN} of 56578", image.struct_size);
    let f = s.get(CHARACTER_TAG)?.fields.get(CHARACTER_FIELD).ok_or_else(|| anyhow::anyhow!("the character data has no field [{CHARACTER_FIELD}]"))?;
    anyhow::ensure!(f.child == IMAGE_TAG && f.offset as usize == PROFILE_OFFSET, "character field [{CHARACTER_FIELD}] is not {IMAGE_TAG:#010x} at +{PROFILE_OFFSET} in this build");
    let p = s.get(PROFILE_TAG)?.fields.first().ok_or_else(|| anyhow::anyhow!("the profile has no field 0"))?;
    anyhow::ensure!(p.child == CHARACTER_TAG && p.offset == 0, "profile field 0 is not {CHARACTER_TAG:#010x} at +0 in this build");
    let r = s.get(REQUEST_TAG)?.fields.first().ok_or_else(|| anyhow::anyhow!("the 702 request has no field 0"))?;
    anyhow::ensure!(r.child == IMAGE_TAG && r.offset == 0, "702 request field 0 is not {IMAGE_TAG:#010x} at +0 in this build");
    Ok(s)
}

/// The image in a 702 body (`u16 message id || args`): field 0 of the request.
pub fn extract(body: &[u8]) -> anyhow::Result<Vec<u8>> {
    let s = check_schemas()?;
    let d = Decoder::new(s).decode_at(REQUEST_TAG, body, 16)?;
    let image = d.object.get(..IMAGE_LEN).ok_or_else(|| anyhow::anyhow!("the decoded request is {} bytes", d.object.len()))?;
    Ok(image.to_vec())
}

/// Investment 702 arrived: keep the character user data (knob on).
pub fn note_702(body: &[u8]) {
    if !enabled() {
        return;
    }
    match extract(body) {
        Ok(image) => {
            let set = image.iter().filter(|b| **b != 0).count();
            match crate::player_store::set_character_user_data(&image) {
                Some(true) => warn_once(&format!("kept {set}"), format!("      💾 D1_CHARACTER_USER_DATA: kept the character user data (702, {set} non-zero bytes)")),
                Some(false) => {}
                None => warn_once("no store", "      ⚠ D1_CHARACTER_USER_DATA: no player store, the 702 data is not kept".into()),
            }
        }
        Err(e) => warn_once(&format!("702 {e}"), format!("      ⛔ D1_CHARACTER_USER_DATA: a 702 body ({} B) is not kept: {e:#}", body.len())),
    }
}

/// Write `image` into a decoded profile object. True when the object changed.
pub fn apply(object: &mut [u8], image: &[u8]) -> bool {
    if image.len() != IMAGE_LEN {
        return false;
    }
    let Some(field) = object.get_mut(PROFILE_OFFSET..PROFILE_OFFSET + IMAGE_LEN) else { return false };
    if field == image {
        return false;
    }
    field.copy_from_slice(image);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn schemas() -> bool {
        let path = d1_eboot::image::default_eboot();
        if std::env::var_os("D1_EBOOT").is_none() && !std::path::Path::new(&path).exists() {
            eprintln!("SKIP: the selected executable is absent; set D1_EBOOT to an owned image");
            return false;
        }
        check_schemas().expect("the supplied or selected executable must provide compatible schemas");
        true
    }

    /// A canonical image with two plain 8-bit leaves set: `0x808018dd` (+32) field 1 `0x80801927`
    /// (+16) fields 5 and 6 (+984, +985), so image +1032 and +1033 (fields.tsv).
    fn image(seed: u8) -> Vec<u8> {
        let mut im = vec![0u8; IMAGE_LEN];
        im[1032] = seed;
        im[1033] = seed.wrapping_add(1);
        let e = d1_rsat::encode(IMAGE_TAG, &im).unwrap();
        let im = d1_rsat::decode(IMAGE_TAG, &e.payload).unwrap().object;
        assert!(im.iter().any(|b| *b != 0), "the pattern survives the codec");
        im
    }

    fn body(image: &[u8]) -> Vec<u8> {
        let mut req = vec![0u8; d1_rsat::schemas().unwrap().get(REQUEST_TAG).unwrap().struct_size as usize];
        req[..image.len()].copy_from_slice(image);
        let e = d1_rsat::encode(REQUEST_TAG, &req).unwrap();
        let mut w = d1_rsat::bits::BitWriter::new();
        w.write(702, 16);
        w.append(&e.payload, e.bits);
        w.finish().1
    }

    #[test]
    fn a_702_body_yields_its_image() {
        if !schemas() {
            return;
        }
        let im = image(0x31);
        assert_eq!(extract(&body(&im)).unwrap(), im);
    }

    #[test]
    fn the_image_lands_in_the_profiles_field_7_and_survives_the_codec() {
        if !schemas() {
            return;
        }
        let size = d1_rsat::schemas().unwrap().get(PROFILE_TAG).unwrap().struct_size as usize;
        let mut object = vec![0u8; size];
        let im = image(0x52);
        assert!(apply(&mut object, &im));
        assert!(!apply(&mut object, &im), "a second apply changes nothing");
        let e = d1_rsat::encode(PROFILE_TAG, &object).unwrap();
        let back = d1_rsat::decode(PROFILE_TAG, &e.payload).unwrap().object;
        assert_eq!(&back[PROFILE_OFFSET..PROFILE_OFFSET + IMAGE_LEN], &im[..]);
    }

    #[test]
    fn the_knob_is_off_unless_set() {
        FORCE.with(|f| f.set(Some(false)));
        assert!(!enabled());
        FORCE.with(|f| f.set(None));
    }
}
