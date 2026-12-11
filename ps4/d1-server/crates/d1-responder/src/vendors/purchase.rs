// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Buying: investment 901 `vendor_buy_item`, request `0x80801777` = `{u8 vendor, i16 sale, u64
//! stamp}` (decoded, runs sense69 and sense88).
//!
//! The client names only the vendor and the sale; everything else is the sale table and the
//! manifest's rules. In D1 several things were purchases at a vendor, and go through here:
//! - ordinary purchases (Eva's emblems, the quartermasters' gear);
//! - picking up a bounty: a Bounty Tracker "Available Bounties" sale priced 0 Glimmer;
//! - decoding an engram: a Cryptarch "Decode Engram" sale whose price is the engram
//!   ([`super::cryptarch`]);
//! - Armsday: a "Foundry Orders" sale, and its later "Armsday Delivery" sale priced in the order
//!   ([`super::armsday`]).
//!
//! Checks, in order, each refusing with the game's own `VendorItemStatus`:
//! 1. the sale exists, and the vendor is not a package or preview (`inhibitBuying`): NotAvailable;
//! 2. the vendor offers it now ([`super::rotation`]; Xûr off his weekend): OutsidePurchaseWindow;
//! 3. the sale's `requiredLevel` (manifest) against the character's level: NoProgression;
//! 4. one at a time: a bounty already held (UniquenessViolation), a cosmetic already owned
//!    (AlreadyOwned; Eva's emblem said "Can only hold one at a time", run sense69);
//! 5. Armsday's order and delivery rules;
//! 6. every cost, from the cost item's own bucket (the client's price check `0x26D6E0`): NoFunds;
//! 7. room in the item's bucket: NoInventorySpace.
//!
//! A refundable sale (refundPolicy ≠ 0 in the manifest: only Eververse and the Silver Dust vendor)
//! leaves a receipt that expires after its `refundLimit` (15 minutes). Other purchases leave none:
//! D1 refunded only Tess Everis's store.

use super::{armsday, cryptarch, refuse, rotation, Clock, Kind, Market, Refusal, Status};
use crate::store::{self, CharacterId, Item, Owner, PlayerStore, Receipt};

/// Cosmetic buckets where an instanced item is held once (ships, vehicles, emblems, shaders,
/// emotes, horns). Observed for emblems (sense69); the rest follow the same collection rule (LIKELY).
const HOLD_ONE: &[u8] = &[0x0c, 0x0d, 0x19, 0x1b, 0x1c, 0x1e];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Purchase {
    pub item: Item,
    pub bucket: u8,
    pub slot: usize,
    pub receipt: Option<Receipt>,
    pub what: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BuyOptions {
    /// Refuse sales the vendor does not offer now.
    pub check_stock: bool,
    /// The refund window in the client's stamp units. `None` = the sale's `refundLimit` minutes
    /// read as seconds (⚠ the stamp's unit is not known; it is compared with the receipt's expiry).
    pub refund_window: Option<u64>,
}

impl Default for BuyOptions {
    fn default() -> Self {
        BuyOptions { check_stock: true, refund_window: None }
    }
}

pub fn character<S: PlayerStore + ?Sized>(s: &S, chr: CharacterId) -> Result<store::Character, Refusal> {
    s.characters().into_iter().find(|c| c.id == chr)
        .ok_or_else(|| Refusal { status: Status::UnknownError, why: format!("no character {chr:#x}") })
}

pub fn buy<S: PlayerStore + Clone>(s: &mut S, m: &Market, chr: CharacterId, vendor: u8, sale: u16, clock: Clock, opts: BuyOptions) -> Result<Purchase, Refusal> {
    let Some(sold) = m.sales.get(&(vendor, sale)).cloned() else {
        return refuse(Status::NotAvailable, format!("vendor {vendor} has no sale {sale}"));
    };
    let c = character(s, chr)?;
    let v = m.vendor(vendor);
    if v.map(|v| v.inhibit_buying).unwrap_or(false) {
        return refuse(Status::NotAvailable, format!("{} is a package or preview, not a store", v.unwrap().name));
    }
    if opts.check_stock && v.is_some() && !rotation::offered(m.t, vendor, clock.minutes()).contains(&sale) {
        let st = if m.kind(vendor) == Kind::Xur { Status::OutsidePurchaseWindow } else { Status::NotAvailable };
        return refuse(st, format!("vendor {vendor} does not offer sale {sale} this period"));
    }
    let rule = m.t.rules.get(&(vendor, sale)).copied();
    if let Some(r) = rule {
        if r.required_level > c.level {
            return refuse(Status::NoProgression, format!("sale {vendor}.{sale} requires level {} (the character is {})", r.required_level, c.level));
        }
    }
    if m.t.decode_sales.contains_key(&(vendor, sale)) {
        return cryptarch::decode(s, m, chr, vendor, sale, &sold);
    }
    let title = m.t.category_title(vendor, sale).to_string();
    let mut work = s.clone();
    if m.kind(vendor) == Kind::Gunsmith {
        armsday::check(&work, m, chr, vendor, sale, &title, clock)?;
    }
    let row = m.t.items.get(&sold.item).copied();
    check_collection(&work, chr, sold.bucket, sold.item, sold.instanced, row.map(|r| r.item_type))?;
    for &(ci, q, b) in &sold.costs {
        if q == 0 {
            continue;
        }
        let o = store::owner_of(b, chr);
        let have = store::count(&work, o, b, ci);
        if have < u64::from(q) {
            return refuse(Status::NoFunds, format!("{ci} (bucket {b:#x}): have {have}, price {q}"));
        }
        store::take(&mut work, o, b, ci, q).map_err(|e| Refusal { status: Status::NoFunds, why: e })?;
    }
    if sold.bucket == store::TEMPORARY {
        // A "Collect" sale: the price is a finished bounty or quest item, and the item is a
        // temporary reward pseudo-item (bucket 0x13 holds one slot). Nothing is stored: the rewards
        // of what was handed in (and of the pseudo-item itself) are granted (`bounties::grant`).
        let mut rewards = Vec::new();
        for &(ci, _, _) in &sold.costs {
            if let Some(b) = m.t.bounties.get(&ci) {
                if !crate::bounties::complete(&work, m.t, chr, ci) {
                    return refuse(Status::NoUnlock, format!("{ci}'s objectives are not complete"));
                }
                rewards.extend(b.rewards.iter().copied());
            }
        }
        if let Some(b) = m.t.bounties.get(&sold.item) {
            rewards.extend(b.rewards.iter().copied());
        }
        let granted = crate::bounties::grant(&mut work, m.t, chr, &rewards).map_err(|e| Refusal { status: Status::NoInventorySpace, why: e })?;
        *s = work;
        return Ok(Purchase { item: Item::stack(sold.item, 1), bucket: sold.bucket, slot: 0, receipt: None,
                             what: format!("vendor {vendor} sale {sale}: handed in {:?}; rewards {granted}", sold.costs) });
    }
    let max = row.map(|r| r.max_stack).unwrap_or(0);
    let (item, slot) = deliver(&mut work, chr, sold.item, sold.instanced, sold.bucket, 1, max)?;
    let receipt = match rule {
        Some(r) if r.refund_policy != 0 => {
            let window = opts.refund_window.unwrap_or(u64::from(r.refund_limit) * 60);
            let rc = Receipt { vendor, sale, item: item.clone(), bucket: sold.bucket, costs: sold.costs.clone(),
                               bought: clock.stamp, expires: clock.stamp.saturating_add(window) };
            let mut all = work.receipts(chr);
            all.retain(|x| x.expires > clock.stamp);
            all.push(rc.clone());
            work.set_receipts(chr, all);
            Some(rc)
        }
        _ => None,
    };
    if m.kind(vendor) == Kind::Gunsmith {
        armsday::record(&mut work, m, chr, vendor, sale, &title, clock);
    }
    *s = work;
    Ok(Purchase {
        what: format!("vendor {vendor} sale {sale}: item {} -> bucket {:#x} slot {slot}; costs {:?}{}", sold.item, sold.bucket, sold.costs,
                      if receipt.is_some() { "; refundable" } else { "" }),
        item, bucket: sold.bucket, slot, receipt,
    })
}

/// The one-at-a-time rules a new item meets, shared by a purchase and `give`: a bounty or quest
/// already held (UniquenessViolation), a cosmetic already owned (AlreadyOwned).
pub(crate) fn check_collection<S: PlayerStore + ?Sized>(
    s: &S, chr: CharacterId, bucket: u8, content: u16, instanced: bool, item_type: Option<u8>,
) -> Result<(), Refusal> {
    let owner = store::owner_of(bucket, chr);
    let is_bounty = bucket == store::BOUNTIES || item_type == Some(4);
    if (is_bounty || bucket == store::QUESTS) && store::count(s, owner, bucket, content) > 0 {
        return refuse(Status::UniquenessViolation, format!("{content} is already held"));
    }
    if instanced && HOLD_ONE.contains(&bucket) && held_anywhere(s, chr, content) {
        return refuse(Status::AlreadyOwned, format!("{content} can only be held one at a time"));
    }
    Ok(())
}

/// Put the sold item into its bucket: a new instance (minted) or a stack of `quantity`. Returns the
/// item and its slot; NoInventorySpace when the bucket has no room. Shared by a purchase and `give`.
pub(crate) fn deliver<S: PlayerStore + ?Sized>(
    work: &mut S, chr: CharacterId, content: u16, instanced: bool, bucket: u8, quantity: u32, max_stack: u32,
) -> Result<(Item, usize), Refusal> {
    let owner = store::owner_of(bucket, chr);
    let item = if instanced {
        Item::instanced(content, work.mint_soid(), 0)
    } else {
        Item::stack(content, quantity)
    };
    let slot = store::give(work, owner, bucket, item.clone(), max_stack)
        .map_err(|e| Refusal { status: Status::NoInventorySpace, why: e })?;
    if instanced && slot_unlock_enabled() {
        open_weapon_slot(work, chr, bucket, content);
    }
    Ok((item, slot))
}

/// `D1_SLOT_UNLOCK_ON_PICKUP` (default on, the game's own rule; `0` turns it off).
pub(crate) fn slot_unlock_enabled() -> bool {
    std::env::var("D1_SLOT_UNLOCK_ON_PICKUP").map(|v| v.trim() != "0").unwrap_or(true)
}

/// The completion sub the character screen reads for a weapon slot's padlock: primary 615 (flag
/// 2503), special 616 (2504), heavy 614 (2502), by the weapon buckets 0x02, 0x03, 0x04. The flags are
/// the ones the 56578 client's unlock evaluator queries when the character screen opens, each served
/// alone to see which padlock it opens (runs lock1-lock4, loot5, loot6; notes/ps4-56578-blockers-2026-10-26.md); flag to
/// sub is the client's unlock-flag table (tools/ps4_setup/d1-flagtable.py), the same subs
/// tools/ps4_setup/d1-geared-profile-flags.ps1 sets.
pub(crate) fn weapon_slot_sub(bucket: u8) -> Option<(u16, &'static str)> {
    match bucket {
        0x02 => Some((615, "primary")),
        0x03 => Some((616, "special")),
        0x04 => Some((614, "heavy")),
        _ => None,
    }
}

/// The first weapon a character gets for a slot opens that slot, as in the game: set the slot's
/// completion sub to 2 (completed) when it is not already. Never clears or touches another sub.
/// In the served store the sub lives in the profile (`+0x53C0`), so the push and the save carry it.
/// Returns whether it opened the slot (one log line then, none when it was already open).
pub(crate) fn open_weapon_slot<S: PlayerStore + ?Sized>(s: &mut S, chr: CharacterId, bucket: u8, by: u16) -> bool {
    let Some((sub, name)) = weapon_slot_sub(bucket) else { return false };
    if usize::from(sub) >= store::PROFILE_COMPLETION_COUNT {
        tracing::warn!("      ⚠ weapon slot: {name} sub {sub} is outside the completion record; skipped");
        return false;
    }
    if s.completion(chr, sub) == 2 {
        return false;
    }
    s.set_completion(chr, sub, 2);
    tracing::warn!("      ⭐ weapon slot: {name} opened (sub {sub}) by content {by}");
    true
}

/// Held by the tests that set `D1_SLOT_UNLOCK_ON_PICKUP` or assert on the slots it opens.
#[cfg(test)]
pub(crate) static KNOB_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// The most one `give` adds: the profile slot's quantity field (`+0x10`) is a u32 in the served layout,
/// but the client's own limit is not known, so a stack stays far below it (9,999, under `u16::MAX`).
pub const GIVE_MAX_QUANTITY: u32 = 9999;

/// `give HASH [QTY]` (the store's control command): any item named by its manifest hash, into the
/// character's inventory at no cost, by the code a purchase delivers with (collection rules,
/// [`deliver`]); no vendor, price or refund receipt. The bucket, instancing and stack size are the
/// item's own row (`data/social/items.tsv`, the client item table and the manifest); a hash the
/// client data does not know is refused. A stack larger than the item's stack size fills further slots.
pub fn give<S: PlayerStore + Clone>(s: &mut S, t: &crate::tables::Tables, chr: CharacterId, hash: u32, quantity: u32) -> Result<Purchase, Refusal> {
    let Some(content) = crate::content::item_index(hash) else {
        return refuse(Status::NotAvailable, format!("item {hash:#010x} is not in the client's item table"));
    };
    let Some(row) = t.items.get(&content).copied() else {
        return refuse(Status::NotAvailable, format!("item {hash:#010x} (content {content}) has no item row"));
    };
    if store::bucket(row.bucket).is_none() || row.bucket == store::TEMPORARY {
        return refuse(Status::NotAvailable, format!("item {hash:#010x} (content {content}) is kept in bucket {:#x}, which holds nothing", row.bucket));
    }
    if quantity == 0 || quantity > GIVE_MAX_QUANTITY {
        return refuse(Status::NoQuantity, format!("a quantity of {quantity} (1 to {GIVE_MAX_QUANTITY})"));
    }
    character(s, chr)?;
    let mut work = s.clone();
    check_collection(&work, chr, row.bucket, content, row.instanced(), Some(row.item_type))?;
    let (item, slot, note) = if row.instanced() {
        let (item, slot) = deliver(&mut work, chr, content, true, row.bucket, 1, row.max_stack)?;
        let note = if quantity > 1 { format!("; ⚠ an instanced item is given once, not {quantity}") } else { String::new() };
        (item, slot, note)
    } else {
        // No stack limit in the row: the cap is the limit. Held plus given must fit the u32 field.
        let max = if row.max_stack == 0 { GIVE_MAX_QUANTITY } else { row.max_stack };
        let held = store::count(&work, store::owner_of(row.bucket, chr), row.bucket, content);
        if held + u64::from(quantity) > u64::from(u32::MAX) {
            return refuse(Status::NoQuantity, format!("{held} held plus {quantity} would overflow the quantity field"));
        }
        let (mut left, mut first) = (quantity, None);
        while left > 0 {
            let part = left.min(max);
            let (_, slot) = deliver(&mut work, chr, content, false, row.bucket, part, max)?;
            first.get_or_insert(slot);
            left -= part;
        }
        (Item::stack(content, quantity), first.unwrap_or(0), String::new())
    };
    *s = work;
    Ok(Purchase {
        what: format!("gave item {hash:#010x} (content {content}) -> bucket {:#x} slot {slot}{note}", row.bucket),
        item, bucket: row.bucket, slot, receipt: None,
    })
}

fn held_anywhere<S: PlayerStore + ?Sized>(s: &S, chr: CharacterId, content: u16) -> bool {
    HOLD_ONE.iter().any(|b| store::count(s, Owner::Character(chr), *b, content) > 0)
        || store::count(s, Owner::Account, store::VAULT_GENERAL, content) > 0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::store::tests::CHR;
    use crate::store::{count, Owner};
    use crate::vendors::testing::{market, rich, SATURDAY, WEDNESDAY};

    #[test]
    fn the_first_special_or_heavy_weapon_opens_its_slot_and_a_second_changes_nothing() {
        let mut s = crate::store::tests::wire();
        assert_eq!((s.completion(CHR, 616), s.completion(CHR, 614), s.completion(CHR, 615)), (0, 0, 0));
        assert!(open_weapon_slot(&mut s, CHR, 0x03, 1));
        assert_eq!((s.completion(CHR, 616), s.completion(CHR, 614), s.completion(CHR, 615)), (2, 0, 0));
        assert_eq!(s.profile[crate::store::PROFILE_COMPLETIONS + 616], 2, "in the profile that is pushed and saved");
        assert!(!open_weapon_slot(&mut s, CHR, 0x03, 2), "already open: no second log");
        assert!(open_weapon_slot(&mut s, CHR, 0x04, 3));
        assert_eq!((s.completion(CHR, 616), s.completion(CHR, 614), s.completion(CHR, 615)), (2, 2, 0));
        assert!(open_weapon_slot(&mut s, CHR, 0x02, 4));
        assert_eq!(s.completion(CHR, 615), 2);
        assert!(!open_weapon_slot(&mut s, CHR, 0x05, 5), "not a weapon bucket");
    }

    #[test]
    fn delivering_a_weapon_opens_the_slot_and_the_knob_off_leaves_it() {
        // The knob is read from the environment: every test that sets it or asserts on what it
        // opens holds KNOB_LOCK, so parallel tests never see it switched off.
        let _knob = KNOB_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let mut s = crate::store::tests::wire();
        deliver(&mut s, CHR, 3598, true, 0x03, 1, 1).unwrap();
        assert_eq!(s.completion(CHR, 616), 2);
        deliver(&mut s, CHR, 3598, true, 0x04, 1, 1).unwrap();
        assert_eq!(s.completion(CHR, 614), 2);
        deliver(&mut s, CHR, 872, false, 0x05, 3, 200).unwrap();
        assert_eq!(s.completion(CHR, 615), 0, "a stack opens nothing");
        std::env::set_var("D1_SLOT_UNLOCK_ON_PICKUP", "0");
        let mut off = crate::store::tests::wire();
        deliver(&mut off, CHR, 3598, true, 0x03, 1, 1).unwrap();
        deliver(&mut off, CHR, 3598, true, 0x04, 1, 1).unwrap();
        std::env::remove_var("D1_SLOT_UNLOCK_ON_PICKUP");
        assert_eq!((off.completion(CHR, 616), off.completion(CHR, 614)), (0, 0));
    }

    fn at(unix: i64) -> Clock {
        Clock { unix, stamp: 0xB11 }
    }

    /// Eva's emblems rotate (12 of 46 a day); these tests buy a known sale whatever the day's pick.
    const ANY_STOCK: BuyOptions = BuyOptions { check_stock: false, refund_window: None };

    #[test]
    fn evas_command_emblem_costs_570_glimmer_and_leaves_no_receipt() {
        let m = market();
        let mut s = rich();
        let p = buy(&mut s, &m, CHR, 6, 23, at(WEDNESDAY), ANY_STOCK).unwrap();
        assert_eq!(p.item.content, 840);
        assert_eq!(p.bucket, 0x19);
        assert_ne!(p.item.instance, 0);
        assert_eq!(count(&s, Owner::Account, 0x1f, 869), 24_430);
        assert!(p.receipt.is_none(), "Eva's sales are not refundable");
        assert!(s.receipts(CHR).is_empty());
        let again = buy(&mut s, &m, CHR, 6, 23, at(WEDNESDAY), ANY_STOCK).unwrap_err();
        assert_eq!(again.status, Status::AlreadyOwned, "Can only hold one at a time");
        assert_eq!(count(&s, Owner::Account, 0x1f, 869), 24_430, "a refused purchase changes nothing");
    }

    #[test]
    fn an_eververse_emote_leaves_a_15_minute_receipt() {
        let m = market();
        let mut s = rich();
        let p = buy(&mut s, &m, CHR, 12, 60, at(WEDNESDAY), BuyOptions { check_stock: false, refund_window: None }).unwrap();
        let r = p.receipt.unwrap();
        assert_eq!(r.expires, 0xB11 + 15 * 60);
        assert_eq!(s.receipts(CHR).len(), 1);
        assert_eq!(count(&s, Owner::Account, 0x22, 873), 1_500, "Air Guitar is 500 Silver");
    }

    #[test]
    fn no_funds_and_no_stock_are_refused_with_the_games_status() {
        let m = market();
        let mut poor = crate::store::tests::memory();
        assert_eq!(buy(&mut poor, &m, CHR, 6, 23, at(WEDNESDAY), ANY_STOCK).unwrap_err().status, Status::NoFunds);
        let mut s = rich();
        let xur_sale = *crate::tables::tables().category_sales(5, 5).first().unwrap();
        assert_eq!(buy(&mut s, &m, CHR, 5, xur_sale, at(WEDNESDAY), BuyOptions::default()).unwrap_err().status,
                   Status::OutsidePurchaseWindow, "Xûr is not in the Tower on a Wednesday");
        assert_eq!(buy(&mut s, &m, CHR, 6, 999, at(WEDNESDAY), BuyOptions::default()).unwrap_err().status, Status::NotAvailable);
        assert_eq!(buy(&mut s, &m, CHR, 52, 0, at(WEDNESDAY), BuyOptions::default()).unwrap_err().status,
                   Status::NotAvailable, "a package vendor is not a store");
    }

    #[test]
    fn xur_sells_his_weekend_stock_for_strange_coins() {
        let m = market();
        let mut s = rich();
        let t = crate::tables::tables();
        let offered = rotation::offered(t, 5, SATURDAY / 60);
        // Find an offered sale priced only in what this Guardian holds.
        let sale = offered.iter().copied().find(|k| {
            let sale = &m.sales[&(5, *k)];
            t.rules[&(5, *k)].required_level <= 40 && !sale.costs.is_empty()
                && sale.costs.iter().all(|c| [869, 872, 873, 4548].contains(&c.0) && c.1 <= 50)
        });
        if let Some(k) = sale {
            buy(&mut s, &m, CHR, 5, k, at(SATURDAY), BuyOptions::default()).unwrap();
        }
    }

    /// Eva offers 12 of her 46 emblems a day (category 0, quantity 12): a sale off today's list is
    /// refused when stock is checked.
    #[test]
    fn evas_emblems_rotate_daily() {
        let m = market();
        let t = crate::tables::tables();
        let today = rotation::offered(t, 6, WEDNESDAY / 60);
        let emblems = t.category_sales(6, 0);
        assert_eq!(emblems.iter().filter(|k| today.contains(k)).count(), 12);
        let off = *emblems.iter().find(|k| !today.contains(k)).unwrap();
        let mut s = rich();
        assert_eq!(buy(&mut s, &m, CHR, 6, off, at(WEDNESDAY), BuyOptions::default()).unwrap_err().status, Status::NotAvailable);
    }

    #[test]
    fn the_required_level_is_enforced() {
        let m = market();
        let mut s = rich();
        s.characters[0].level = 5;
        let xur_sale = *rotation::offered(crate::tables::tables(), 5, SATURDAY / 60).iter()
            .find(|k| crate::tables::tables().rules[&(5, **k)].required_level > 5).unwrap();
        assert_eq!(buy(&mut s, &m, CHR, 5, xur_sale, at(SATURDAY), BuyOptions::default()).unwrap_err().status, Status::NoProgression);
    }

    #[test]
    fn a_bounty_is_picked_up_once() {
        let m = market();
        let mut s = rich();
        let t = crate::tables::tables();
        let offered = rotation::offered(t, 7, WEDNESDAY / 60);
        let sale = *t.category_sales(7, 17).iter().find(|k| offered.contains(k)).unwrap();
        let p = buy(&mut s, &m, CHR, 7, sale, at(WEDNESDAY), BuyOptions::default()).unwrap();
        assert_eq!(p.bucket, crate::store::BOUNTIES);
        assert_eq!(buy(&mut s, &m, CHR, 7, sale, at(WEDNESDAY), BuyOptions::default()).unwrap_err().status, Status::UniquenessViolation);
    }

    fn hash_of(content: u16) -> u32 {
        crate::content::item_hash(content).unwrap()
    }

    /// `give`: an instanced weapon (the Khvostov, content 3598, a primary) gets a minted instance in
    /// its own bucket, at no cost and with no receipt.
    #[test]
    fn give_puts_an_instanced_weapon_in_its_bucket_for_free() {
        let mut s = rich();
        let before = count(&s, Owner::Account, 0x1f, 869);
        let p = give(&mut s, crate::tables::tables(), CHR, hash_of(3598), 1).unwrap();
        assert_eq!((p.item.content, p.bucket), (3598, 0x02));
        assert_ne!(p.item.instance, 0);
        assert!(p.receipt.is_none());
        assert_eq!(count(&s, Owner::Character(CHR), 0x02, 3598), 1);
        assert_eq!(count(&s, Owner::Account, 0x1f, 869), before, "no cost");
        assert!(s.receipts(CHR).is_empty());
        let again = give(&mut s, crate::tables::tables(), CHR, hash_of(3598), 5).unwrap();
        assert_ne!(again.item.instance, p.item.instance, "each give mints its own instance");
        assert!(again.what.contains("given once, not 5"), "{}", again.what);
        assert_eq!(count(&s, Owner::Character(CHR), 0x02, 3598), 2, "QTY above 1 is ignored for an instanced item");
    }

    /// A stackable takes QTY, merging into the stack it already has.
    #[test]
    fn give_adds_a_quantity_of_a_stackable() {
        let t = crate::tables::tables();
        let parts = crate::content::item_index(crate::rewards::currencies::WEAPON_PARTS).unwrap();
        let row = t.items[&parts];
        assert!(!row.instanced(), "weapon parts stack");
        let mut s = rich();
        let before = count(&s, Owner::Character(CHR), row.bucket, parts);
        let p = give(&mut s, t, CHR, hash_of(parts), 7).unwrap();
        assert_eq!((p.item.instance, p.bucket), (0, row.bucket));
        assert_eq!(count(&s, Owner::Character(CHR), row.bucket, parts), before + 7);
        give(&mut s, t, CHR, hash_of(parts), 3).unwrap();
        assert_eq!(count(&s, Owner::Character(CHR), row.bucket, parts), before + 10);
        assert_eq!(give(&mut s, t, CHR, hash_of(parts), 0).unwrap_err().status, Status::NoQuantity);
    }

    /// Quantities cannot overflow the u32 field or panic, and the store stays usable afterwards.
    #[test]
    fn give_refuses_overflowing_quantities_cleanly() {
        let t = crate::tables::tables();
        let parts = crate::content::item_index(crate::rewards::currencies::WEAPON_PARTS).unwrap();
        let bucket = t.items[&parts].bucket;
        let mut s = rich();
        assert_eq!(give(&mut s, t, CHR, hash_of(parts), u32::MAX).unwrap_err().status, Status::NoQuantity);
        assert_eq!(give(&mut s, t, CHR, hash_of(parts), GIVE_MAX_QUANTITY + 1).unwrap_err().status, Status::NoQuantity);
        // A stack already at the top of the field: another give is refused, nothing changes.
        let mut full = crate::store::tests::memory();
        crate::store::give(&mut full, Owner::Character(CHR), bucket, Item::stack(parts, u32::MAX - 1), 0).unwrap();
        let held = count(&full, Owner::Character(CHR), bucket, parts);
        assert_eq!(give(&mut full, t, CHR, hash_of(parts), 5).unwrap_err().status, Status::NoQuantity);
        assert_eq!(count(&full, Owner::Character(CHR), bucket, parts), held);
        // store::give itself does not wrap or panic on an overflowing merge: it takes a new slot.
        crate::store::give(&mut full, Owner::Character(CHR), bucket, Item::stack(parts, 5), 0).unwrap();
        assert_eq!(count(&full, Owner::Character(CHR), bucket, parts), held + 5);
        // Later purchases and gives still work.
        buy(&mut s, &market(), CHR, 6, 23, at(WEDNESDAY), ANY_STOCK).unwrap();
        give(&mut s, t, CHR, hash_of(parts), GIVE_MAX_QUANTITY).unwrap();
    }

    #[test]
    fn give_refuses_an_unknown_hash_a_full_bucket_and_an_owned_emblem() {
        let t = crate::tables::tables();
        let mut s = rich();
        let e = give(&mut s, t, CHR, 0xDEAD_BEEF, 1).unwrap_err();
        assert_eq!(e.status, Status::NotAvailable);
        assert!(e.why.contains("0xdeadbeef") && e.why.contains("item table"), "{}", e.why);
        // The primary-weapon bucket holds 10.
        for _ in 0..10 {
            give(&mut s, t, CHR, hash_of(3598), 1).unwrap();
        }
        let full = s.clone();
        assert_eq!(give(&mut s, t, CHR, hash_of(3598), 1).unwrap_err().status, Status::NoInventorySpace);
        assert_eq!(count(&s, Owner::Character(CHR), 0x02, 3598), count(&full, Owner::Character(CHR), 0x02, 3598), "a refusal changes nothing");
        // Eva's Command emblem (content 840): once only, the purchase path's AlreadyOwned.
        assert_eq!((t.items[&840].bucket, t.items[&840].instanced()), (0x19, true));
        give(&mut s, t, CHR, hash_of(840), 1).unwrap();
        let e = give(&mut s, t, CHR, hash_of(840), 1).unwrap_err();
        assert_eq!(e.status, Status::AlreadyOwned);
        assert_eq!(count(&s, Owner::Character(CHR), 0x19, 840), 1);
    }
}
