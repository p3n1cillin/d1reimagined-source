// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! The port allowlist, enforced on both sides.

use serde::Deserialize;

#[derive(Debug, Clone, Default, Deserialize, PartialEq, Eq)]
pub struct RolePorts {
    #[serde(default)]
    pub tcp: Vec<u16>,
    #[serde(default)]
    pub udp: Vec<u16>,
}

/// Role 0 is the "lab" address, role 1 the "loopback" address.
#[derive(Debug, Clone, Default, Deserialize, PartialEq, Eq)]
pub struct Allowlist {
    #[serde(default)]
    pub role0: RolePorts,
    #[serde(default)]
    pub role1: RolePorts,
}

impl Allowlist {
    pub fn standard() -> Self {
        let common = [80, 443, 3075, 8080, 8788, 31315, 32556];
        let mut r0: Vec<u16> = common.to_vec();
        r0.push(4110);
        let mut r1: Vec<u16> = common.to_vec();
        r1.push(31313);
        r0.sort_unstable();
        r1.sort_unstable();
        Allowlist {
            role0: RolePorts { tcp: r0, udp: vec![3075] },
            role1: RolePorts { tcp: r1, udp: vec![3075] },
        }
    }

    pub fn from_file(path: &std::path::Path) -> anyhow::Result<Self> {
        let text = std::fs::read_to_string(path)?;
        Ok(serde_json::from_str(&text)?)
    }

    fn role(&self, role: u8) -> Option<&RolePorts> {
        match role {
            0 => Some(&self.role0),
            1 => Some(&self.role1),
            _ => None,
        }
    }

    pub fn tcp_allowed(&self, role: u8, port: u16) -> bool {
        self.role(role).is_some_and(|r| r.tcp.contains(&port))
    }

    pub fn udp_allowed(&self, role: u8, port: u16) -> bool {
        self.role(role).is_some_and(|r| r.udp.contains(&port))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn standard_matches_contract() {
        let a = Allowlist::standard();
        for p in [80, 443, 3075, 4110, 8080, 8788, 31315, 32556] {
            assert!(a.tcp_allowed(0, p), "role0 tcp {p}");
        }
        assert!(!a.tcp_allowed(0, 31313));
        for p in [31313, 80, 443, 3075, 8080, 8788, 31315, 32556] {
            assert!(a.tcp_allowed(1, p), "role1 tcp {p}");
        }
        assert!(!a.tcp_allowed(1, 4110));
        assert!(a.udp_allowed(0, 3075) && a.udp_allowed(1, 3075));
        assert!(!a.udp_allowed(0, 80));
        assert!(!a.tcp_allowed(2, 80));
    }
}
