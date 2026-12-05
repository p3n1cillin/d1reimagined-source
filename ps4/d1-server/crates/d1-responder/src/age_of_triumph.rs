// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Age of Triumph, stubbed (`D1_AOT_STUB=1`, default off).
//!
//! The only Age of Triumph data in the repository is the record-book progression
//! `d15.summer.record_books.triumph0` in the rewards tables (Bungie's manifest, step costs only).
//! This module finds the record-book progression rows there and, with the knob on, logs each at
//! startup as `stub: ...` so the register can say what exists. Nothing is served or changed: the
//! progression is data only, and the raid challenge rules (the weekly challenge modifiers, the
//! book's records as play) are not built and not invented here.

use crate::rewards::tables::{ProgressionDef, Tables};

/// The progression identifiers of the record books carry this segment (`d15.<season>.record_books.<book>`).
const RECORD_BOOK_SEGMENT: &str = ".record_books.";

/// The knob.
pub fn enabled() -> bool {
    std::env::var("D1_AOT_STUB").is_ok_and(|v| v == "1")
}

/// The record-book progression rows of `t`, by identifier.
pub fn record_book_rows(t: &Tables) -> Vec<&ProgressionDef> {
    let mut v: Vec<&ProgressionDef> = t.progressions.values().filter(|p| p.identifier.contains(RECORD_BOOK_SEGMENT)).collect();
    v.sort_by(|a, b| a.identifier.cmp(&b.identifier));
    v
}

/// The `stub:` line for one row. Only the Age of Triumph book (`triumph`) is named as such; the
/// other record books in the table are not Age of Triumph and say so.
pub fn stub_line(p: &ProgressionDef) -> String {
    if p.identifier.contains("triumph") {
        format!("stub: Age of Triumph record book {}: progression served as data only; raid challenge rules not built", p.identifier)
    } else {
        format!("stub: record book {} (not Age of Triumph): progression served as data only; no challenge rules built", p.identifier)
    }
}

/// All the lines for `t`.
pub fn stub_lines(t: &Tables) -> Vec<String> {
    record_book_rows(t).into_iter().map(stub_line).collect()
}

/// Log the record-book rows when `D1_AOT_STUB=1`; a no-op otherwise.
pub fn log_startup() {
    if !enabled() {
        return;
    }
    let lines = stub_lines(crate::rewards::tables::tables());
    if lines.is_empty() {
        tracing::warn!("stub: Age of Triumph: no record-book progression rows in the rewards tables");
    }
    for l in lines {
        tracing::warn!("{l}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_triumph_book_is_found_in_the_rewards_tables() {
        let lines = stub_lines(crate::rewards::tables::tables());
        assert!(
            lines.iter().any(|l| l
                == "stub: Age of Triumph record book d15.summer.record_books.triumph0: progression served as data only; raid challenge rules not built"),
            "{lines:?}"
        );
    }

    #[test]
    fn only_record_book_progressions_are_listed_and_the_others_are_not_called_triumph() {
        let t = crate::rewards::tables::tables();
        let rows = record_book_rows(t);
        assert!(rows.len() >= 2, "the table has several record books");
        assert!(rows.iter().all(|p| p.identifier.contains(".record_books.")));
        let lines = stub_lines(t);
        assert_eq!(lines.iter().filter(|l| l.starts_with("stub: Age of Triumph")).count(), 1);
        assert!(lines.iter().all(|l| l.starts_with("stub: ")));
    }
}
