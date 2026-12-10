// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//! Running `d1-oracle` without paying its start-up on every call.
//!
//! Each `d1-oracle` process reads, hashes and loads the client executable before it does anything,
//! about 1.3-2 s; an equip made several calls and waited seconds. [`Command`] has the shape of
//! [`std::process::Command`] for the calls the responder makes, but sends each one to a long-lived
//! `d1-oracle serve` process (which keeps the executable loaded) and reads its answer back. The
//! oracle stays a separate program, as before: this crate still does not link it.
//!
//! A caller that finds every serving process busy starts another; idle ones are kept for the next
//! call. If serving fails at all (an older oracle without `serve`, a broken pipe), the call runs as
//! a one-shot process instead, so the answer is the same either way. `D1_ORACLE_SERVE=0` turns
//! serving off.

use std::ffi::{OsStr, OsString};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, ChildStdout, Output, Stdio};
use std::sync::Mutex;

/// The line that ends each command's output (`d1-oracle`'s `SERVE_END`).
const END: &str = "\u{1}D1-ORACLE-END";

struct Server {
    /// The program and its leading arguments, the pool's key.
    oracle: String,
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

impl Drop for Server {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

static IDLE: Mutex<Vec<Server>> = Mutex::new(Vec::new());

fn serving() -> bool {
    std::env::var("D1_ORACLE_SERVE").map(|v| v != "0").unwrap_or(true)
}

fn start(program: &str, prefix: &[OsString], key: &str) -> std::io::Result<Server> {
    let mut cmd = std::process::Command::new(program);
    cmd.args(prefix).arg("serve").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let mut child = cmd.spawn()?;
    let stdin = child.stdin.take().ok_or_else(|| std::io::Error::other("no stdin"))?;
    let stdout = BufReader::new(child.stdout.take().ok_or_else(|| std::io::Error::other("no stdout"))?);
    Ok(Server { oracle: key.to_owned(), child, stdin, stdout })
}

/// One command's answer from a serving process: its stdout, exit code and error text.
fn ask(server: &mut Server, args: &[String], cwd: &Path) -> std::io::Result<(Vec<u8>, i32, String)> {
    let req = serde_json::json!({ "args": args, "cwd": cwd.to_string_lossy() });
    writeln!(server.stdin, "{req}")?;
    server.stdin.flush()?;
    let mut out = Vec::new();
    loop {
        let mut line = String::new();
        if server.stdout.read_line(&mut line)? == 0 {
            return Err(std::io::Error::other("the oracle stopped"));
        }
        if let Some(at) = line.find(END) {
            out.extend_from_slice(line[..at].as_bytes());
            let rest = line[at + END.len()..].trim();
            let (code, error) = rest.split_once(' ').unwrap_or((rest, ""));
            return Ok((out, code.parse().unwrap_or(1), error.to_owned()));
        }
        out.extend_from_slice(line.as_bytes());
    }
}

fn exit_status(code: i32) -> std::process::ExitStatus {
    #[cfg(windows)]
    {
        use std::os::windows::process::ExitStatusExt;
        std::process::ExitStatus::from_raw(code as u32)
    }
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        std::process::ExitStatus::from_raw((code & 0xFF) << 8)
    }
}

/// A `d1-oracle` call: build it like a [`std::process::Command`], then [`Command::output`].
pub struct Command {
    oracle: String,
    /// Leading arguments before the command's own (`-I script.py` for a Python tool that serves
    /// the same protocol, e.g. the talent node tool).
    prefix: Vec<OsString>,
    args: Vec<OsString>,
    cwd: Option<PathBuf>,
}

impl Command {
    pub fn new(oracle: impl AsRef<OsStr>) -> Self {
        Self { oracle: oracle.as_ref().to_string_lossy().into_owned(), prefix: Vec::new(), args: Vec::new(), cwd: None }
    }

    /// A program run with leading arguments, served the same way (`program prefix.. serve`).
    pub fn with_prefix<I, S>(program: impl AsRef<OsStr>, prefix: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: AsRef<OsStr>,
    {
        let mut c = Self::new(program);
        c.prefix = prefix.into_iter().map(|a| a.as_ref().to_owned()).collect();
        c
    }

    fn key(&self) -> String {
        std::iter::once(self.oracle.clone())
            .chain(self.prefix.iter().map(|a| a.to_string_lossy().into_owned()))
            .collect::<Vec<_>>()
            .join("\u{1f}")
    }
    pub fn arg(&mut self, a: impl AsRef<OsStr>) -> &mut Self {
        self.args.push(a.as_ref().to_owned());
        self
    }
    pub fn args<I, S>(&mut self, args: I) -> &mut Self
    where
        I: IntoIterator<Item = S>,
        S: AsRef<OsStr>,
    {
        self.args.extend(args.into_iter().map(|a| a.as_ref().to_owned()));
        self
    }
    pub fn current_dir(&mut self, dir: impl AsRef<Path>) -> &mut Self {
        self.cwd = Some(dir.as_ref().to_owned());
        self
    }

    /// Run it: through a serving process when possible, else as a one-shot process.
    pub fn output(&mut self) -> std::io::Result<Output> {
        let utf8: Option<Vec<String>> = self.args.iter().map(|a| a.to_str().map(str::to_owned)).collect();
        if let (true, Some(args)) = (serving(), utf8) {
            let cwd = match &self.cwd {
                Some(d) => d.clone(),
                None => std::env::current_dir()?,
            };
            if let Some(o) = self.served(&args, &cwd) {
                return Ok(o);
            }
        }
        let mut cmd = std::process::Command::new(&self.oracle);
        cmd.args(&self.prefix).args(&self.args);
        if let Some(d) = &self.cwd {
            cmd.current_dir(d);
        }
        cmd.output()
    }

    fn served(&self, args: &[String], cwd: &Path) -> Option<Output> {
        let key = self.key();
        let taken = {
            let mut idle = IDLE.lock().ok()?;
            idle.iter().position(|s| s.oracle == key).map(|i| idle.swap_remove(i))
        };
        let mut server = match taken {
            Some(s) => s,
            None => start(&self.oracle, &self.prefix, &key).ok()?,
        };
        let (stdout, code, error) = ask(&mut server, args, cwd).ok()?;
        // An oracle without `serve` fails the request itself; serving it again would fail again.
        if code != 0 && error.contains("unrecognized subcommand 'serve'") {
            return None;
        }
        if let Ok(mut idle) = IDLE.lock() {
            idle.push(server);
        }
        Some(Output { status: exit_status(code), stdout, stderr: error.into_bytes() })
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_command_keeps_its_arguments_in_order() {
        let mut c = super::Command::new("d1-oracle");
        c.args(["object", "--tag"]).arg("0x80801743").current_dir(".");
        assert_eq!(c.args, ["object", "--tag", "0x80801743"]);
        assert_eq!(c.cwd.as_deref(), Some(std::path::Path::new(".")));
    }

    #[test]
    fn an_exit_code_round_trips() {
        assert!(super::exit_status(0).success());
        assert_eq!(super::exit_status(2).code(), Some(2));
    }
}
