// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! d1-relay: the game's fixed local ports, carried over one WebSocket to a per-tester server set.
//! TLS inside the game's own streams stays end to end; the relay only moves bytes.

pub mod client;
pub mod frame;
pub mod keys;
pub mod mux;
pub mod ports;
pub mod server;
pub mod sets;
pub mod ws;
