// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Binary frames, one per WebSocket binary message: `u8 type | u32 id (BE) | payload`.

use std::fmt;

pub const T_OPEN_TCP: u8 = 0x01;
pub const T_DATA: u8 = 0x02;
pub const T_CLOSE: u8 = 0x03;
pub const T_OPEN_RESULT: u8 = 0x04;
pub const T_UDP: u8 = 0x10;
pub const T_PING: u8 = 0x20;
pub const T_PONG: u8 = 0x21;

/// Largest DATA payload in one frame.
pub const MAX_DATA: usize = 65536;

/// OPEN_RESULT status codes.
pub const ST_OK: u8 = 0;
pub const ST_FAILED: u8 = 1;
pub const ST_NOT_ALLOWED: u8 = 2;
pub const ST_TOO_MANY: u8 = 3;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Frame {
    OpenTcp { id: u32, role: u8, port: u16 },
    OpenResult { id: u32, status: u8 },
    Data { id: u32, data: Vec<u8> },
    Close { id: u32 },
    Udp { id: u32, role: u8, port: u16, data: Vec<u8> },
    Ping(u64),
    Pong(u64),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum FrameError {
    Short,
    UnknownType(u8),
    BadLength(&'static str),
}

impl fmt::Display for FrameError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            FrameError::Short => write!(f, "frame too short"),
            FrameError::UnknownType(t) => write!(f, "unknown frame type 0x{t:02x}"),
            FrameError::BadLength(w) => write!(f, "bad length: {w}"),
        }
    }
}

impl std::error::Error for FrameError {}

fn head(t: u8, id: u32, cap: usize) -> Vec<u8> {
    let mut v = Vec::with_capacity(5 + cap);
    v.push(t);
    v.extend_from_slice(&id.to_be_bytes());
    v
}

impl Frame {
    pub fn encode(&self) -> Vec<u8> {
        match self {
            Frame::OpenTcp { id, role, port } => {
                let mut v = head(T_OPEN_TCP, *id, 3);
                v.push(*role);
                v.extend_from_slice(&port.to_be_bytes());
                v
            }
            Frame::OpenResult { id, status } => {
                let mut v = head(T_OPEN_RESULT, *id, 1);
                v.push(*status);
                v
            }
            Frame::Data { id, data } => {
                let mut v = head(T_DATA, *id, data.len());
                v.extend_from_slice(data);
                v
            }
            Frame::Close { id } => head(T_CLOSE, *id, 0),
            Frame::Udp { id, role, port, data } => {
                let mut v = head(T_UDP, *id, 3 + data.len());
                v.push(*role);
                v.extend_from_slice(&port.to_be_bytes());
                v.extend_from_slice(data);
                v
            }
            Frame::Ping(n) => {
                let mut v = head(T_PING, 0, 8);
                v.extend_from_slice(&n.to_be_bytes());
                v
            }
            Frame::Pong(n) => {
                let mut v = head(T_PONG, 0, 8);
                v.extend_from_slice(&n.to_be_bytes());
                v
            }
        }
    }

    pub fn decode(b: &[u8]) -> Result<Frame, FrameError> {
        if b.len() < 5 {
            return Err(FrameError::Short);
        }
        let t = b[0];
        let id = u32::from_be_bytes([b[1], b[2], b[3], b[4]]);
        let p = &b[5..];
        match t {
            T_OPEN_TCP => {
                if p.len() != 3 {
                    return Err(FrameError::BadLength("OPEN_TCP"));
                }
                Ok(Frame::OpenTcp { id, role: p[0], port: u16::from_be_bytes([p[1], p[2]]) })
            }
            T_OPEN_RESULT => {
                if p.len() != 1 {
                    return Err(FrameError::BadLength("OPEN_RESULT"));
                }
                Ok(Frame::OpenResult { id, status: p[0] })
            }
            T_DATA => {
                if p.len() > MAX_DATA {
                    return Err(FrameError::BadLength("DATA over 65536"));
                }
                Ok(Frame::Data { id, data: p.to_vec() })
            }
            T_CLOSE => {
                if !p.is_empty() {
                    return Err(FrameError::BadLength("CLOSE"));
                }
                Ok(Frame::Close { id })
            }
            T_UDP => {
                if p.len() < 3 {
                    return Err(FrameError::BadLength("UDP"));
                }
                Ok(Frame::Udp {
                    id,
                    role: p[0],
                    port: u16::from_be_bytes([p[1], p[2]]),
                    data: p[3..].to_vec(),
                })
            }
            T_PING | T_PONG => {
                // 8 bytes, or none (read as 0)
                if p.len() != 8 && !p.is_empty() {
                    return Err(FrameError::BadLength("PING/PONG"));
                }
                let n = if p.is_empty() { 0 } else { u64::from_be_bytes(p.try_into().unwrap()) };
                Ok(if t == T_PING { Frame::Ping(n) } else { Frame::Pong(n) })
            }
            other => Err(FrameError::UnknownType(other)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rt(f: Frame) {
        assert_eq!(Frame::decode(&f.encode()).unwrap(), f);
    }

    #[test]
    fn round_trips() {
        rt(Frame::OpenTcp { id: 1, role: 1, port: 31313 });
        rt(Frame::OpenResult { id: 0xdead_beef, status: ST_NOT_ALLOWED });
        rt(Frame::Data { id: 7, data: vec![1, 2, 3] });
        rt(Frame::Data { id: 7, data: vec![9; MAX_DATA] });
        rt(Frame::Close { id: 9 });
        rt(Frame::Udp { id: 3, role: 0, port: 3075, data: vec![0xaa; 100] });
        rt(Frame::Udp { id: 3, role: 0, port: 3075, data: vec![] });
        rt(Frame::Ping(u64::MAX));
        rt(Frame::Pong(5));
    }

    #[test]
    fn layout_is_type_id_payload() {
        let b = Frame::OpenTcp { id: 0x0102_0304, role: 1, port: 0x7a51 }.encode();
        assert_eq!(b, [0x01, 1, 2, 3, 4, 1, 0x7a, 0x51]);
        let b = Frame::Ping(1).encode();
        assert_eq!(b, [0x20, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    }

    #[test]
    fn rejects_bad_frames() {
        assert_eq!(Frame::decode(&[1, 0, 0]), Err(FrameError::Short));
        assert_eq!(Frame::decode(&[0x77, 0, 0, 0, 1]), Err(FrameError::UnknownType(0x77)));
        assert!(Frame::decode(&[T_CLOSE, 0, 0, 0, 1, 9]).is_err());
        assert!(Frame::decode(&[T_PING, 0, 0, 0, 0, 1, 2]).is_err());
        assert_eq!(Frame::decode(&[T_PING, 0, 0, 0, 0]), Ok(Frame::Ping(0)));
        assert!(Frame::decode(&[T_OPEN_TCP, 0, 0, 0, 1, 0]).is_err());
        assert!(Frame::decode(&[T_UDP, 0, 0, 0, 1, 0, 0]).is_err());
        let mut big = vec![T_DATA, 0, 0, 0, 1];
        big.extend(vec![0u8; MAX_DATA + 1]);
        assert!(Frame::decode(&big).is_err());
    }
}
