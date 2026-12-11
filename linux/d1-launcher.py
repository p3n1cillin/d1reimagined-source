#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-2.0-or-later
"""D1 Reimagined launcher for Linux: a Qt window around d1-linux.sh.

Put this file next to d1-linux.sh (the macos/ folder of the source tree) and run:
    python3 d1-launcher.py
Needs PyQt6:  sudo dnf install python3-pyqt6   (Fedora)

Everything the command line does is here: a Setup checklist that shows what is done and runs what is
missing, Play / Stop, Settings (edits ~/.config/d1reimagined/linux.env and the tester key file), and a
Diagnostics tab that makes a bug report with keys and addresses removed. Administrator passwords are asked
in a dialog (sudo --askpass). The tester key is never shown or logged.
"""
import glob
import json
import os
import platform
import re
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

VERSION = "0.2"
HERE = Path(__file__).resolve().parent
# Release mode: the launcher sits in <release>/linux/ of the Linux zip, which carries its own servers
# (bin/linux/servers) and emulator (bin/linux/shadPS4.AppImage). Nothing needs building or locating.
REL = HERE.parent if (HERE.name == "linux" and (HERE.parent / "RELEASE.txt").is_file() and (HERE.parent / "bin" / "linux").is_dir()) else None
CONF_DIR = Path.home() / ".config" / "d1reimagined"
CONF = CONF_DIR / "linux.env"
KEYFILE = CONF_DIR / "tester-key.txt"
LAB_IP = "10.77.0.2"
HOSTS_MARK = "# >>> D1 local redirects (d1-linux.sh)"
SERVER_BINS = ("shadnet-server", "d1-responder", "d1-activity-host", "d1-relay")


# ---------------------------------------------------------------- askpass mode (run by sudo, not the GUI)
def askpass_main():
    """sudo -A runs this: ask the GUI process for the password over a private socket and print it."""
    sock_path = os.environ.get("D1_ASKPASS_SOCK", "")
    prompt = sys.argv[2] if len(sys.argv) > 2 else "Password:"
    try:
        s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        s.connect(sock_path)
        s.sendall(f"{os.getppid()}\t{prompt}".encode() + b"\n")   # the parent is the asking sudo
        data = b""
        while not data.endswith(b"\n"):
            chunk = s.recv(4096)
            if not chunk:
                break
            data += chunk
        sys.stdout.write(data.decode().rstrip("\n") + "\n")
        sys.exit(0 if data else 1)
    except OSError:
        sys.exit(1)


if len(sys.argv) > 1 and sys.argv[1] == "--askpass":
    askpass_main()

from PyQt6.QtCore import QProcess, QProcessEnvironment, QSettings, QTimer, QUrl, Qt  # noqa: E402
from PyQt6.QtGui import QDesktopServices, QFont, QGuiApplication  # noqa: E402
from PyQt6.QtNetwork import QLocalServer  # noqa: E402
from PyQt6.QtWidgets import (  # noqa: E402
    QApplication, QCheckBox, QComboBox, QFileDialog, QFormLayout, QFrame, QGridLayout, QGroupBox, QHBoxLayout,
    QInputDialog, QLabel, QLineEdit, QListWidget, QMainWindow, QMessageBox, QPlainTextEdit, QProgressBar,
    QPushButton, QRadioButton, QScrollArea, QSplitter, QTabWidget, QVBoxLayout, QWidget,
)


# ---------------------------------------------------------------- settings file (linux.env)
def read_env():
    vals = {}
    if CONF.is_file():
        for line in CONF.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            try:
                parts = shlex.split(v)
                vals[k.strip()] = parts[0] if parts else ""
            except ValueError:
                vals[k.strip()] = v.strip()
    if REL:
        own = vals.get("D1_USE_OWN") == "1"      # developers: keep their own source and emulator
        put = vals.setdefault if own else vals.__setitem__
        put("D1_SRC", str(REL))
        put("D1_EMU", str(REL / "bin" / "linux"))
        app = REL / "bin" / "linux" / "shadPS4.AppImage"
        if app.is_file():
            put("D1_EMU_BIN", str(app))
        if (REL / "bin" / "linux" / "servers").is_dir():
            put("D1_SERVER_BIN", str(REL / "bin" / "linux" / "servers"))
    return vals


def write_env(updates):
    """Set or remove (empty value) the given keys; every other line stays as it was."""
    CONF_DIR.mkdir(parents=True, exist_ok=True)
    lines = CONF.read_text().splitlines() if CONF.is_file() else []
    done, out = set(), []
    for line in lines:
        k = line.split("=", 1)[0].strip() if "=" in line and not line.lstrip().startswith("#") else None
        if k in updates:
            if updates[k] != "" and k not in done:
                out.append(f"{k}={shlex.quote(updates[k])}")
            done.add(k)
        else:
            out.append(line)
    for k, v in updates.items():
        if k not in done and v != "":
            out.append(f"{k}={shlex.quote(v)}")
    CONF.write_text("\n".join(out) + "\n")


def data_dir(env=None):
    env = env if env is not None else read_env()
    return Path(env.get("D1_DATA") or Path(os.environ.get("XDG_DATA_HOME", Path.home() / ".local/share")) / "D1Reimagined")


def valid_key_text(text):
    """The launcher's rule: d1t_ in lower case, then 32 characters 0-9 A-Z without I L O U (any case typed)."""
    t = "".join(text.split()).strip("\"'")
    if len(t) != 36 or t[:4].lower() != "d1t_":
        return None
    rest = t[4:].upper()
    if any(c not in "0123456789ABCDEFGHJKMNPQRSTVWXYZ" for c in rest):
        return None
    return "d1t_" + rest


# ---------------------------------------------------------------- system tools
def pkg_manager():
    for m in ("dnf", "apt-get", "pacman"):
        if shutil.which(m):
            return m
    return None


# tool -> package name per package manager
TOOL_PKGS = {
    "curl": {"dnf": "curl", "apt-get": "curl", "pacman": "curl"},
    "openssl": {"dnf": "openssl", "apt-get": "openssl", "pacman": "openssl"},
    "ip": {"dnf": "iproute", "apt-get": "iproute2", "pacman": "iproute2"},
    "pgrep": {"dnf": "procps-ng", "apt-get": "procps", "pacman": "procps-ng"},
}
BUILD_PKGS = {
    "cargo": {"dnf": ["cargo", "rust"], "apt-get": ["cargo"], "pacman": ["rust"]},
    "protoc": {"dnf": ["protobuf-compiler", "protobuf-devel"], "apt-get": ["protobuf-compiler", "libprotobuf-dev"], "pacman": ["protobuf"]},
    "libatomic": {"dnf": ["libatomic"], "apt-get": ["libatomic1"], "pacman": []},
}


def which(cmd):
    if shutil.which(cmd):
        return True
    for d in ("/usr/sbin", "/sbin", f"{Path.home()}/.cargo/bin"):
        if (Path(d) / cmd).exists():
            return True
    return False


def has_libatomic():
    pats = ("/usr/lib*/libatomic.so*", "/usr/lib/*/libatomic.so*", "/lib*/libatomic.so*")
    return any(glob.glob(p) for p in pats)


def missing_tools(kind="run", lite=False):
    """Names of missing tools for kind 'run' (needed to play) or 'build' (needed to compile the servers).
    lite: the project's servers with an emulator that has its own network need only curl and pgrep."""
    if kind == "run":
        return [t for t in (("curl", "pgrep") if lite else TOOL_PKGS) if not which(t)]
    out = [t for t in ("cargo", "protoc") if not which(t)]
    if not has_libatomic():
        out.append("libatomic")
    return out


def packages_for(tools, mgr):
    pk = []
    for t in tools:
        v = TOOL_PKGS.get(t, {}).get(mgr) if t in TOOL_PKGS else BUILD_PKGS.get(t, {}).get(mgr)
        for p in ([v] if isinstance(v, str) else (v or [])):
            if p not in pk:
                pk.append(p)
    return pk


def install_command(pkgs, mgr):
    base = {"dnf": ["sudo", "-A", "dnf", "install", "-y"], "apt-get": ["sudo", "-A", "apt-get", "install", "-y"],
            "pacman": ["sudo", "-A", "pacman", "-S", "--noconfirm"]}[mgr]
    return base + pkgs


# ---------------------------------------------------------------- folder checks
def check_game(path):
    return bool(path) and (Path(path) / "eboot.bin").is_file()


def check_update(path, game):
    if path:
        return Path(path).is_dir()
    return True   # blank: one merged dump, or the default "<game>-UPDATE" next to it (the script decides)


def check_src(path):
    return bool(path) and (Path(path) / "ps4" / "d1-server").is_dir() and (Path(path) / "tools" / "ps4_setup").is_dir()


def check_emu(path, binary=""):
    if binary.startswith("/"):
        return Path(binary).is_file()
    return bool(path) and (Path(path) / (binary or "shadps4")).is_file()


def bin_dir(src):
    own = read_env().get("D1_SERVER_BIN")
    if own:
        return Path(own)
    return Path(src) / "ps4" / "d1-server" / "target" / "release"


def servers_built(src, hosted=False):
    """The project's servers need only d1-relay; This PC needs the local servers and d1-pkg (to prepare)."""
    bins = ("d1-relay",) if hosted else SERVER_BINS + ("d1-pkg",)
    return bool(src) and all((bin_dir(src) / b).is_file() for b in bins)


def prepared(env, hosted=False):
    """Hosted play needs only the client patch; This PC also needs the plain ELF and the served manifest."""
    d = data_dir(env)
    names = ("d1-lab-orbit-0133.xml",) if hosted else ("eboot-56578.elf", "manifest-56578.bin", "d1-lab-orbit-0133.xml")
    return all((d / f).is_file() for f in names)


def lab_up():
    try:
        out = subprocess.run(["ip", "-4", "addr", "show", "dev", "lo"], capture_output=True, text=True, timeout=3).stdout
        return f"inet {LAB_IP}/" in out
    except Exception:
        return False


def hosts_set():
    try:
        return HOSTS_MARK in Path("/etc/hosts").read_text()
    except OSError:
        return False


def ports_ok():
    """Ports 80 and 443 open to ordinary programs (net-up sets the sysctl)."""
    try:
        return int(Path("/proc/sys/net/ipv4/ip_unprivileged_port_start").read_text().strip()) <= 80
    except (OSError, ValueError):
        return False


_contained_cache = {}


def emu_contained(env):
    """(carries the contained network, can move ports 80/443), as d1-linux.sh will see it. An AppImage is read once the script
    has unpacked it; until then the CI-built one (which has both) is assumed."""
    net = env.get("D1_LINUX_NET", "auto")
    if net == "lab":
        return (False, False)
    b = env.get("D1_EMU_BIN") or ""
    if b.endswith(".AppImage"):
        found = sorted((data_dir(env) / "appimage").glob("*/usr/bin/shadps4"), key=lambda q: q.stat().st_mtime)
        path = found[-1] if found else None
        if path is None:
            return (True, True)
    else:
        path = Path(b) if b.startswith("/") else Path(env.get("D1_EMU", "")) / (b or "shadps4")
    try:
        st = path.stat()
    except OSError:
        return (False, False)
    key = (str(path), st.st_mtime_ns)
    if key in _contained_cache:
        return _contained_cache[key]
    needles = (b"D1_NET_CONTAINED", b"D1_NET_LOW_PORT_OFFSET")
    found = [False, False]
    try:
        with open(path, "rb") as fh:
            tail = b""
            while True:
                chunk = fh.read(8 << 20)
                if not chunk:
                    break
                data = tail + chunk
                for i, n in enumerate(needles):
                    if n in data:
                        found[i] = True
                tail = data[-32:]
                if all(found):
                    break
    except OSError:
        pass
    res = (found[0], found[1])
    _contained_cache[key] = res
    return res


def state_file(env):
    return data_dir(env) / "gui-state.json"


def read_state(env):
    try:
        return json.loads(state_file(env).read_text())
    except (OSError, ValueError):
        return {}


def write_state(env, **kv):
    st = read_state(env)
    st.update(kv)
    try:
        data_dir(env).mkdir(parents=True, exist_ok=True)
        state_file(env).write_text(json.dumps(st))
    except OSError:
        pass


def size_key(env):
    return f"{env.get('D1_WIDTH', '') or '1920'}x{env.get('D1_HEIGHT', '') or '1080'}"


def config_done(env):
    st = read_state(env)
    return bool(st.get("config_done")) and st.get("size") == size_key(env)


def key_saved():
    return KEYFILE.is_file() and KEYFILE.stat().st_size > 0


# ---------------------------------------------------------------- plain-language errors
FRIENDLY = [
    (r"relay lookup said HTTP 40[13]", "The tester key was rejected.",
     "Get a new key with /tester-key in the project's Discord and paste it on the Play tab."),
    (r"relay lookup said HTTP 429", "Too many connection attempts.", "Wait a minute and press Play again."),
    (r"relay lookup said HTTP 503", "The project's servers are not taking connections right now.", "Try again in a few minutes."),
    (r"relay lookup failed", "Could not reach the project's servers.", "Check your internet connection and try again."),
    (r"no tester key", "There is no tester key yet.", "Paste your tester key on the Play tab."),
    (r"is not in the d1t_", "That does not look like a tester key.", "Copy it again from Discord (it starts with d1t_)."),
    (r"servers are full|refused: server full|All places are taken", "The hosted servers are full.", "Waiting and retrying automatically."),
    (r"still say 'unknown key'|refused: unknown key|Check your tester key", "The servers do not recognise this key.",
     "Get a new key with /tester-key in Discord and paste it on the Play tab."),
    (r"cannot bind", "The connection needs ports 80 and 443.", "Run Setup > Ports 80 and 443, then press Play again."),
    (r"a game or relay is already running", "A game is already running.", "Close it (or press Stop) and wait a few seconds."),
    (r"emulator did not confirm its contained network|exited before it confirmed", "The emulator did not start properly.",
     "Open Diagnostics, copy the bug report and send it to the project. The emulator's own log is in the run folder."),
    (r"could not unpack", "The emulator file could not be unpacked.", "Check that bin/linux/shadPS4.AppImage is complete and executable."),
    (r"GLIBC_[0-9.]+' not found", "This emulator needs a newer system than yours.", "Use the emulator from the project's release, built for older systems."),
    (r"ports already in use", "Another run is still going.",
     "Press Stop, or restart the computer, then try again."),
    (r"missing .*d1-relay|missing .*shadnet-server|missing .*d1-responder|missing .*d1-activity-host", "The servers are not built yet.",
     "Run Setup > Build the servers."),
    (r"missing .*eboot-56578\.elf|missing .*manifest-56578|missing .*d1-lab-orbit", "The game files are not prepared yet.",
     "Run Setup > Prepare the game files."),
    (r"is not on lo|hosts redirects missing", "The network is not set up.", "Run Setup > Network."),
    (r"the relay ended \(exit", "The connection to the project's servers ended.", "Press Play to reconnect."),
    (r"servers not reachable after|a server exited early", "The local servers did not start.",
     "Open Diagnostics > Copy bug report and send it to the project."),
    (r"set D1_(GAME|SRC|EMU)", "A folder is not set.", "Choose your game folder on the Play tab."),
]


def friendly(line):
    for pat, title, advice in FRIENDLY:
        if re.search(pat, line):
            return title, advice
    return None


PROGRESS = [
    (r"unpacking the emulator", "Unpacking the emulator (once)..."),
    (r"connecting to our servers", "Connecting to the project's servers..."),
    (r"relay ready", "Connected. Starting the game..."),
    (r"waiting for the servers", "Starting the local servers (this can take a while the first time)..."),
    (r"servers up", "Servers are up. Starting the game..."),
    (r"the emulator confirms its contained network", "Game started. Press X at the title."),
    (r"Entering state 'bootflow:", "Signing in..."),
    (r"Entering state 'setup:orbit", "In orbit."),
    (r"Entering state 'activity:in_world'", "In the game world."),
]


def progress_for(line):
    for pat, msg in PROGRESS:
        if re.search(pat, line):
            return msg
    return None


# ---------------------------------------------------------------- bug report text (secrets and addresses removed)
SECRET_PATTERNS = [
    (re.compile(r"d1t_[0-9A-Za-z]{20,}"), "d1t_<key removed>"),
    (re.compile(r"wss?://[^\s\"']+"), "wss://<address removed>"),
    (re.compile(r"(Authorization:\s*Bearer\s+)\S+", re.I), r"\1<removed>"),
    (re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"), "<install id removed>"),
]


def scrub(text):
    home = str(Path.home())
    text = text.replace(home, "~")
    for pat, rep in SECRET_PATTERNS:
        text = pat.sub(rep, text)
    return text


def tail_lines(path, n):
    try:
        with open(path, "rb") as fh:
            fh.seek(0, os.SEEK_END)
            size = fh.tell()
            fh.seek(max(0, size - 400_000))
            data = fh.read().decode(errors="replace")
        return data.splitlines()[-n:]
    except OSError:
        return []


def grep_lines(path, pattern, n):
    rx = re.compile(pattern)
    out = []
    try:
        with open(path, "rb") as fh:
            for raw in fh:
                line = raw.decode(errors="replace").rstrip()
                if rx.search(line):
                    out.append(line)
    except OSError:
        return []
    return out[-n:]


def build_report(run, env):
    lines = [f"D1 Reimagined Linux launcher {VERSION}", f"date: {time.strftime('%Y-%m-%d %H:%M:%S %z')}",
             f"system: {platform.platform()}"]
    try:
        for l in Path("/etc/os-release").read_text().splitlines():
            if l.startswith("PRETTY_NAME="):
                lines.append("distro: " + l.split("=", 1)[1].strip('"'))
    except OSError:
        pass
    shown = ("D1_WIDTH", "D1_HEIGHT", "D1_FPS", "D1_FPS_FAST_GUARD", "D1_FULLSCREEN", "D1_OVERLAY", "D1_PC_LAYOUT")
    lines.append("settings: " + " ".join(f"{k}={env[k]}" for k in shown if env.get(k)))
    if REL:
        lines.append("release mode: " + str(REL.name))
    lines.append(f"servers built: {servers_built(env.get('D1_SRC', ''))} (relay only: {servers_built(env.get('D1_SRC', ''), True)}); "
                 f"prepared: {prepared(env)} (hosted: {prepared(env, True)}); "
                 f"network: {lab_up()}; key saved: {key_saved()}; low ports open: {ports_ok()}")
    if run is not None:
        run = Path(run)
        lines += ["", f"run folder: {run.name}", "files: " + ", ".join(sorted(p.name for p in run.iterdir()))[:400]]
        em = run / "emulator.log"
        for title, pat, n in (("game states and errors", r"Entering state '|for reason 'error", 25),
                              ("crashes", r"guest signal|guest fault|Trace/breakpoint|SIGSEGV|crash_info|Failed to validate", 15)):
            got = grep_lines(em, pat, n)
            if got:
                lines += ["", f"--- emulator.log: {title}"] + got
        for name, n in (("relay.err.log", 15), ("activity-host.err.log", 10), ("responder.err.log", 10), ("shadnet.err.log", 10)):
            t = tail_lines(run / name, n)
            if t:
                lines += ["", f"--- {name}"] + t
    return scrub("\n".join(lines)) + "\n"


# ---------------------------------------------------------------- the window
class Launcher(QMainWindow):
    def __init__(self):
        super().__init__()
        ver = ""
        if REL:
            try:
                ver = " " + (REL / "RELEASE.txt").read_text().splitlines()[0].replace("D1 Reimagined tester release", "").strip()
            except (OSError, IndexError):
                pass
        self.setWindowTitle(f"D1 Reimagined{ver} - Linux")
        self.resize(940, 760)
        self.qs = QSettings("d1reimagined", "linux-launcher")
        self.script = self.find_script()
        self.proc = None
        self.queue = []
        self.on_done = None
        self.last_run_folder = None
        self.current_label = ""
        self.problem = None
        self.stopping = False
        self.full_retries = 0
        self.last_play = None
        self.ask_cache = None
        self.ask_pid = None
        self.mgr = pkg_manager()

        # password helper: a private socket and a tiny wrapper that sudo -A calls
        self.tmp = Path(tempfile.mkdtemp(prefix="d1gui-"))
        os.chmod(self.tmp, 0o700)
        self.sock_path = str(self.tmp / "ask.sock")
        self.server = QLocalServer(self)
        self.server.listen(self.sock_path)
        self.server.newConnection.connect(self.on_ask)
        helper = self.tmp / "askpass.sh"
        helper.write_text(f'#!/bin/sh\nexec {shlex.quote(sys.executable)} {shlex.quote(str(Path(__file__).resolve()))} --askpass "$@"\n')
        os.chmod(helper, 0o700)
        self.helper = str(helper)

        central = QWidget()
        self.setCentralWidget(central)
        root = QVBoxLayout(central)
        self.banner = QLabel("")
        self.banner.setWordWrap(True)
        self.banner.setMargin(6)
        root.addWidget(self.banner)
        self.bar = QProgressBar()
        self.bar.setRange(0, 1)
        self.bar.setTextVisible(False)
        self.bar.setMaximumHeight(6)
        root.addWidget(self.bar)
        split = QSplitter(Qt.Orientation.Vertical)
        root.addWidget(split, 1)

        self.tabs = QTabWidget()
        self.tabs.addTab(self.build_play_tab(), "Play")
        self.tabs.addTab(self.build_setup_tab(), "Setup")
        self.tabs.addTab(self.build_settings_tab(), "Settings")
        self.tabs.addTab(self.build_diag_tab(), "Help / Diagnostics")
        split.addWidget(self.tabs)

        self.logbox = QWidget()
        lv = QVBoxLayout(self.logbox)
        lv.setContentsMargins(0, 0, 0, 0)
        self.log = QPlainTextEdit()
        self.log.setReadOnly(True)
        self.log.setMaximumBlockCount(20000)
        f = QFont("monospace")
        f.setStyleHint(QFont.StyleHint.Monospace)
        self.log.setFont(f)
        lv.addWidget(self.log)
        split.addWidget(self.logbox)
        split.setSizes([480, 200])
        row = QHBoxLayout()
        self.show_log = QCheckBox("Show details")
        self.show_log.setChecked(self.qs.value("show_log", "false") == "true")
        self.show_log.toggled.connect(self.on_show_log)
        row.addWidget(self.show_log)
        row.addStretch()
        root.addLayout(row)
        self.on_show_log(self.show_log.isChecked())

        self.load_settings()
        self.restore_choices()
        self.refresh_all()
        if not self.script:
            self.set_banner("d1-linux.sh was not found next to this program. Put d1-launcher.py in the same folder as d1-linux.sh.", "bad")
        elif self.first_run():
            self.tabs.setCurrentIndex(0)
            self.set_banner("Welcome. Choose your game folder, paste your tester key, then press Play. "
                            "Play does the one-time setup for you.", "info")
        else:
            self.set_banner("Ready.", "ok")
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.refresh_all)
        self.timer.start(5000)
        geo = self.qs.value("geometry")
        if geo:
            self.restoreGeometry(geo)

    # ---------------------------------------------------------------- basics
    @staticmethod
    def find_script():
        forced = os.environ.get("D1_GUI_SCRIPT")
        if forced and Path(forced).is_file():
            return Path(forced)
        for c in (HERE / "d1-linux.sh", HERE / "macos" / "d1-linux.sh"):
            if c.is_file():
                return c
        return None

    def say(self, text):
        self.log.appendPlainText(text)

    def set_banner(self, text, kind="info"):
        colours = {"ok": "#1f7a3a", "info": "#245b9e", "warn": "#9a6a00", "bad": "#b3261e"}
        self.banner.setText(text)
        self.banner.setStyleSheet(f"color: white; background: {colours.get(kind, '#245b9e')}; border-radius: 4px;")

    def on_show_log(self, on):
        self.logbox.setVisible(on)
        self.qs.setValue("show_log", "true" if on else "false")

    def first_run(self):
        env = read_env()
        return not (env.get("D1_GAME") and prepared(env, True))

    def script_cmd(self, *args):
        return ["bash", str(self.script), *args]

    # ---------------------------------------------------------------- tabs
    def build_play_tab(self):
        w = QWidget()
        v = QVBoxLayout(w)
        g = QGroupBox("Your game")
        gl = QHBoxLayout(g)
        self.play_game = QLineEdit()
        self.play_game.setReadOnly(True)
        self.play_game.setPlaceholderText("Choose the folder with your Destiny 1 dump (the one with eboot.bin)")
        self.play_game_ok = QLabel("")
        b = QPushButton("Choose...")
        b.clicked.connect(self.choose_game)
        gl.addWidget(self.play_game, 1)
        gl.addWidget(self.play_game_ok)
        gl.addWidget(b)
        v.addWidget(g)
        g = QGroupBox("Servers")
        gl = QVBoxLayout(g)
        self.rb_hosted = QRadioButton("The project's servers (needs a tester key)")
        self.rb_local = QRadioButton("Servers on this computer (offline test)")
        self.rb_hosted.setChecked(True)
        gl.addWidget(self.rb_hosted)
        gl.addWidget(self.rb_local)
        v.addWidget(g)
        self.key_box = QGroupBox("Tester key (from /tester-key in the project's Discord)")
        kl = QHBoxLayout(self.key_box)
        self.play_key = QLineEdit()
        self.play_key.setEchoMode(QLineEdit.EchoMode.Password)
        self.play_key.setPlaceholderText("d1t_...")
        kl.addWidget(self.play_key, 1)
        b = QPushButton("Paste")
        b.clicked.connect(lambda: self.play_key.setText(QGuiApplication.clipboard().text()))
        kl.addWidget(b)
        b = QPushButton("Save key")
        b.clicked.connect(lambda: self.save_key(self.play_key))
        kl.addWidget(b)
        v.addWidget(self.key_box)
        row = QHBoxLayout()
        row.addWidget(QLabel("Start at:"))
        self.session = QComboBox()
        self.session.addItem("Orbit", "orbit")
        self.session.addItem("Mission 1 (A Guardian Rises)", "mission1")
        self.session.addItem("Tower (project's servers: Mission 1, then the Tower)", "tower")
        row.addWidget(self.session, 1)
        v.addLayout(row)
        self.rb_local.toggled.connect(self.on_mode)
        self.todo_label = QLabel("")
        self.todo_label.setWordWrap(True)
        v.addWidget(self.todo_label)
        row = QHBoxLayout()
        self.play_btn = QPushButton("Play")
        self.play_btn.setMinimumHeight(52)
        self.play_btn.clicked.connect(self.on_play)
        self.stop_btn = QPushButton("Stop")
        self.stop_btn.setMinimumHeight(52)
        self.stop_btn.setEnabled(False)
        self.stop_btn.clicked.connect(self.on_stop)
        row.addWidget(self.play_btn, 3)
        row.addWidget(self.stop_btn, 1)
        v.addLayout(row)
        hint = QLabel("Play does any missing one-time setup first (it asks before it starts). "
                      "Close the game window or press Stop to shut everything down.")
        hint.setWordWrap(True)
        v.addWidget(hint)
        v.addStretch()
        return w

    def build_setup_tab(self):
        w = QWidget()
        v = QVBoxLayout(w)
        self.step_rows = {}
        grid = QGridLayout()
        steps = [
            ("tools", "System tools", "curl, openssl and a few more small programs.", self.act_tools),
            ("folders", "Folders", "Your game folder (Play tab).", self.act_folders),
            ("build", "Build the servers", "Compiles the servers and relay with Rust. Takes a while, once.", self.act_build),
            ("prepare", "Prepare the game files", "Makes the files the game needs from your dump.", self.act_prepare),
            ("network", "Network", "Local address and hosts entries. Needed again after each restart.", self.act_network),
            ("config", "Emulator settings", "Writes the emulator's own configuration (backs it up first).", self.act_config),
            ("caps", "Ports 80 and 443", "Lets ordinary programs use ports 80 and 443 (until restart). Only for emulators without their own network.", self.act_caps),
            ("key", "Tester key", "Needed for the project's servers (Play tab).", self.act_key),
        ]
        for i, (key, title, tip, fn) in enumerate(steps):
            icon = QLabel("")
            icon.setMinimumWidth(24)
            name = QLabel(f"<b>{title}</b><br><small>{tip}</small>")
            name.setWordWrap(True)
            detail = QLabel("")
            detail.setWordWrap(True)
            btn = QPushButton("Run")
            btn.clicked.connect(lambda _=False, f=fn: f())
            grid.addWidget(icon, i, 0)
            grid.addWidget(name, i, 1)
            grid.addWidget(detail, i, 2)
            grid.addWidget(btn, i, 3)
            self.step_rows[key] = (icon, detail, btn)
            if key == "build":
                self.build_row_widgets = [icon, name, detail, btn]
        grid.setColumnStretch(1, 3)
        grid.setColumnStretch(2, 2)
        v.addLayout(grid)
        row = QHBoxLayout()
        b = QPushButton("Set up everything")
        b.setMinimumHeight(40)
        b.clicked.connect(self.on_setup_all)
        row.addWidget(b)
        b = QPushButton("Remove network changes")
        b.clicked.connect(lambda: self.enqueue([("Remove network changes", self.script_cmd("net-down"))]))
        row.addWidget(b)
        row.addStretch()
        v.addLayout(row)
        v.addStretch()
        return w

    def build_settings_tab(self):
        outer = QWidget()
        ov = QVBoxLayout(outer)
        ov.setContentsMargins(0, 0, 0, 0)
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        ov.addWidget(scroll)
        w = QWidget()
        scroll.setWidget(w)
        v = QVBoxLayout(w)
        self.f = {}
        self.f_ok = {}

        def path_row(form, key, label):
            e = QLineEdit()
            ok = QLabel("")
            ok.setMinimumWidth(110)
            b = QPushButton("Browse")
            h = QHBoxLayout()
            h.addWidget(e, 1)
            h.addWidget(ok)
            h.addWidget(b)

            def pick():
                d = QFileDialog.getExistingDirectory(self, label, e.text() or str(Path.home()))
                if d:
                    e.setText(d)
            b.clicked.connect(pick)
            e.textChanged.connect(self.validate_paths)
            form.addRow(label, h)
            self.f[key] = e
            self.f_ok[key] = ok

        g = QGroupBox("Game")
        form = QFormLayout(g)
        path_row(form, "D1_GAME", "Game folder (the dump with eboot.bin)")
        path_row(form, "D1_UPDATE", "Update folder (blank for one merged dump)")
        v.addWidget(g)

        # the source and emulator are inside a release zip; only a developer or an old-style setup needs these
        self.dev_toggle = QCheckBox("Developer: use my own source and emulator instead of the ones in this release")
        self.f["D1_USE_OWN"] = self.dev_toggle
        v.addWidget(self.dev_toggle)
        self.dev_box = QGroupBox("Source and emulator")
        form = QFormLayout(self.dev_box)
        path_row(form, "D1_SRC", "d1reimagined source folder")
        path_row(form, "D1_EMU", "Emulator build folder")
        b = QPushButton("Find the source and emulator folders for me")
        b.clicked.connect(self.autodetect)
        form.addRow("", b)
        self.f["D1_LINUX_NET"] = QComboBox()
        self.f["D1_LINUX_NET"].addItems(["", "contained", "lab"])
        form.addRow("Network (blank = automatic: the emulator's own for the project's servers, the lab network for This PC)", self.f["D1_LINUX_NET"])
        v.addWidget(self.dev_box)
        self.dev_toggle.setVisible(REL is not None)
        self.dev_toggle.toggled.connect(self.on_dev_toggle)

        g = QGroupBox("Picture")
        form = QFormLayout(g)
        self.f["D1_WIDTH"] = QComboBox()
        self.f["D1_WIDTH"].setEditable(True)
        self.f["D1_WIDTH"].addItems(["", "1920", "2560", "3840"])
        self.f["D1_HEIGHT"] = QComboBox()
        self.f["D1_HEIGHT"].setEditable(True)
        self.f["D1_HEIGHT"].addItems(["", "1080", "1440", "2160"])
        h = QHBoxLayout()
        h.addWidget(self.f["D1_WIDTH"])
        h.addWidget(QLabel("x"))
        h.addWidget(self.f["D1_HEIGHT"])
        form.addRow("Render size (blank = 1920x1080)", h)
        self.f["D1_FPS"] = QComboBox()
        self.f["D1_FPS"].setEditable(True)
        self.f["D1_FPS"].addItems(["", "30", "60", "0"])
        form.addRow("Frame rate (blank = default, 0 = uncapped)", self.f["D1_FPS"])
        self.f["D1_FPS_FAST_GUARD"] = QLineEdit()
        form.addRow("Fast guard (1 or 2 if it feels like slow motion)", self.f["D1_FPS_FAST_GUARD"])
        self.f["D1_FULLSCREEN"] = QComboBox()
        self.f["D1_FULLSCREEN"].addItems(["", "off", "borderless", "exclusive"])
        form.addRow("Fullscreen (blank = default)", self.f["D1_FULLSCREEN"])
        self.f["D1_OVERLAY"] = QCheckBox("Show the frame rate")
        form.addRow("", self.f["D1_OVERLAY"])
        v.addWidget(g)

        g = QGroupBox("Keyboard and mouse")
        form = QFormLayout(g)
        self.f["D1_PC_LAYOUT"] = QCheckBox("PC keyboard-and-mouse layout")
        form.addRow("", self.f["D1_PC_LAYOUT"])
        self.f["D1_KBM_PROMPTS"] = QCheckBox("Keyboard and mouse button prompts")
        form.addRow("", self.f["D1_KBM_PROMPTS"])
        self.f["D1_MOUSE_INVERT_Y"] = QCheckBox("Invert mouse Y")
        form.addRow("", self.f["D1_MOUSE_INVERT_Y"])
        self.f["D1_MOUSE_LOOK_SENS"] = QLineEdit()
        self.f["D1_MOUSE_LOOK_SENS"].setPlaceholderText("1.0")
        form.addRow("Mouse look sensitivity", self.f["D1_MOUSE_LOOK_SENS"])
        self.f["D1_MOUSE_ADS_SENS"] = QLineEdit()
        self.f["D1_MOUSE_ADS_SENS"].setPlaceholderText("1.0")
        form.addRow("Mouse aim-down-sights sensitivity", self.f["D1_MOUSE_ADS_SENS"])
        v.addWidget(g)

        g = QGroupBox("Tester key (from /tester-key in the project's Discord)")
        gl = QHBoxLayout(g)
        self.key_edit = QLineEdit()
        self.key_edit.setEchoMode(QLineEdit.EchoMode.Password)
        self.key_edit.setPlaceholderText("d1t_...")
        gl.addWidget(self.key_edit, 1)
        b = QPushButton("Paste")
        b.clicked.connect(lambda: self.key_edit.setText(QGuiApplication.clipboard().text()))
        gl.addWidget(b)
        b = QPushButton("Save key")
        b.clicked.connect(self.save_key)
        gl.addWidget(b)
        b = QPushButton("Remove")
        b.clicked.connect(self.remove_key)
        gl.addWidget(b)
        self.key_state = QLabel("")
        gl.addWidget(self.key_state)
        v.addWidget(g)
        v.addStretch()

        row = QHBoxLayout()
        row.addStretch()
        b = QPushButton("Save settings")
        b.setMinimumHeight(34)
        b.clicked.connect(self.save_settings)
        row.addWidget(b)
        ov.addLayout(row)
        return outer

    def on_dev_toggle(self):
        self.dev_box.setVisible(not REL or self.dev_toggle.isChecked())

    def build_diag_tab(self):
        w = QWidget()
        v = QVBoxLayout(w)
        v.addWidget(QLabel("Something went wrong? Pick a run, then copy the bug report. Keys and server addresses are removed."))
        self.runs = QListWidget()
        v.addWidget(self.runs, 1)
        row = QHBoxLayout()
        for label, fn in (("Copy bug report", self.copy_report), ("Open run folder", self.open_selected_run),
                          ("Delete old runs (keep 5)", self.cleanup_runs), ("Refresh", self.refresh_runs)):
            b = QPushButton(label)
            b.clicked.connect(fn)
            row.addWidget(b)
        v.addLayout(row)
        row = QHBoxLayout()
        b = QPushButton("Add to the application menu")
        b.clicked.connect(self.add_desktop_entry)
        row.addWidget(b)
        row.addStretch()
        v.addLayout(row)
        return w

    # ---------------------------------------------------------------- settings
    def load_settings(self):
        env = read_env()
        for k, w in self.f.items():
            val = env.get(k, "")
            if isinstance(w, QLineEdit):
                w.setText(val)
            elif isinstance(w, QComboBox):
                w.setCurrentText(val)
            elif isinstance(w, QCheckBox):
                w.setChecked(val != "0" if k == "D1_PC_LAYOUT" else val == "1")
        if not REL and (not self.f["D1_SRC"].text() or not self.f["D1_EMU"].text()):
            self.autodetect(quiet=True)
        self.on_dev_toggle()
        self.validate_paths()
        self.update_key_state()

    def autodetect(self, quiet=False):
        found = []
        if not self.f["D1_SRC"].text() and self.script and self.script.parent.name in ("macos", "linux") and check_src(self.script.parent.parent):
            self.f["D1_SRC"].setText(str(self.script.parent.parent))
            found.append("source")
        if not self.f["D1_SRC"].text():
            for pat in (str(Path.home() / "D1" / "*"), str(Path.home() / "*")):
                for c in sorted(glob.glob(pat)):
                    if check_src(c):
                        self.f["D1_SRC"].setText(c)
                        found.append("source")
                        break
                if self.f["D1_SRC"].text():
                    break
        if not self.f["D1_EMU"].text():
            for pat in ("*/build", "*/build-d1", "*/build/bin"):
                for c in sorted(glob.glob(str(Path.home() / pat))):
                    if check_emu(c):
                        self.f["D1_EMU"].setText(c)
                        found.append("emulator")
                        break
                if self.f["D1_EMU"].text():
                    break
        if not quiet:
            QMessageBox.information(self, "Find folders", ("Found: " + ", ".join(found) + ". Check them and press Save settings.")
                                    if found else "Nothing new was found. Use the Browse buttons.")

    def validate_paths(self):
        game, upd, src, emu = (self.f[k].text().strip() for k in ("D1_GAME", "D1_UPDATE", "D1_SRC", "D1_EMU"))
        results = {"D1_GAME": (check_game(game), "OK" if check_game(game) else "no eboot.bin here"),
                   "D1_UPDATE": (check_update(upd, game), "OK" if upd else "(none)") if check_update(upd, game) else (False, "not found"),
                   "D1_SRC": (check_src(src), "OK" if check_src(src) else "not the source folder"),
                   "D1_EMU": (check_emu(emu, read_env().get("D1_EMU_BIN", "")), "OK" if check_emu(emu, read_env().get("D1_EMU_BIN", "")) else "no shadps4 here")}
        self.play_game.setText(game)
        self.play_game_ok.setText(("✔ OK" if check_game(game) else ("✘ no eboot.bin here" if game else "")))
        self.play_game_ok.setStyleSheet("color: %s" % ("#1f7a3a" if check_game(game) else "#b3261e"))
        for k, (ok, text) in results.items():
            lab = self.f_ok[k]
            lab.setText(("✔ " if ok else "✘ ") + text)
            lab.setStyleSheet("color: %s" % ("#1f7a3a" if ok else "#b3261e"))

    def folders_ok(self):
        env = read_env()
        return check_game(env.get("D1_GAME", "")) and check_src(env.get("D1_SRC", "")) and \
            check_emu(env.get("D1_EMU", ""), env.get("D1_EMU_BIN", "")) and check_update(env.get("D1_UPDATE", ""), env.get("D1_GAME", ""))

    def save_settings(self):
        old = read_env()
        upd = {}
        for k, w in self.f.items():
            if isinstance(w, QLineEdit):
                upd[k] = w.text().strip()
            elif isinstance(w, QComboBox):
                upd[k] = w.currentText().strip()
            elif isinstance(w, QCheckBox):
                if k == "D1_PC_LAYOUT":
                    upd[k] = "" if w.isChecked() else "0"
                else:
                    upd[k] = "1" if w.isChecked() else ""
        if REL and upd.get("D1_USE_OWN") != "1":
            # the bundled source and emulator are found by themselves: keep old paths out of linux.env
            for k in ("D1_SRC", "D1_EMU", "D1_EMU_BIN", "D1_SERVER_BIN"):
                upd[k] = ""
        for k in ("D1_WIDTH", "D1_HEIGHT"):
            if upd[k] and not upd[k].isdigit():
                QMessageBox.warning(self, "Settings", "The render size must be numbers.")
                return
        for k in ("D1_MOUSE_LOOK_SENS", "D1_MOUSE_ADS_SENS"):
            if upd[k]:
                try:
                    float(upd[k])
                except ValueError:
                    QMessageBox.warning(self, "Settings", "Sensitivity must be a number such as 1.0.")
                    return
        write_env(upd)
        self.say(f"settings saved to {CONF}")
        self.set_banner("Settings saved.", "ok")
        self.refresh_all()
        # the render size is written into the emulator's config: apply it now
        if self.script and self.proc is None and self.folders_ok() and \
                (upd.get("D1_WIDTH"), upd.get("D1_HEIGHT")) != (old.get("D1_WIDTH", ""), old.get("D1_HEIGHT", "")):
            self.enqueue([("Emulator settings", self.script_cmd("config"))])

    def choose_game(self):
        cur = self.f["D1_GAME"].text() or str(Path.home())
        d = QFileDialog.getExistingDirectory(self, "Your Destiny 1 folder (with eboot.bin)", cur)
        if not d:
            return
        if not check_game(d):
            QMessageBox.warning(self, "Game folder", "There is no eboot.bin in that folder. Pick the folder that holds it.")
            return
        self.f["D1_GAME"].setText(d)
        write_env({"D1_GAME": d})
        self.set_banner("Game folder saved.", "ok")
        self.refresh_all()

    def save_key(self, edit=None):
        edit = edit if isinstance(edit, QLineEdit) else self.key_edit
        key = valid_key_text(edit.text())
        if not key:
            QMessageBox.warning(self, "Tester key", "That is not a tester key: d1t_ followed by 32 characters "
                                "(0-9 and A-Z without I, L, O, U). Copy it again from Discord.")
            return
        CONF_DIR.mkdir(parents=True, exist_ok=True)
        fd = os.open(KEYFILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as fh:
            fh.write(key + "\n")
        os.chmod(KEYFILE, 0o600)
        self.key_edit.clear()
        self.play_key.clear()
        self.update_key_state()
        self.refresh_all()
        self.set_banner("Tester key saved.", "ok")

    def remove_key(self):
        if KEYFILE.is_file() and QMessageBox.question(self, "Tester key", "Remove the saved tester key?") == QMessageBox.StandardButton.Yes:
            KEYFILE.unlink()
            self.update_key_state()
            self.refresh_all()

    def update_key_state(self):
        self.key_state.setText("key saved" if key_saved() else "no key yet")

    def restore_choices(self):
        if self.qs.value("servers", "hosted") == "local":
            self.rb_local.setChecked(True)
        i = self.session.findData(self.qs.value("session", "orbit"))
        if i >= 0:
            self.session.setCurrentIndex(i)
        self.on_mode()

    def on_mode(self):
        local = self.rb_local.isChecked()
        self.session.model().item(2).setEnabled(not local)
        if local and self.session.currentIndex() == 2:
            self.session.setCurrentIndex(0)
        self.refresh_all()

    # ---------------------------------------------------------------- the checklist
    def step_state(self):
        """key -> (state, detail), state in ok / todo / na."""
        env = read_env()
        src = env.get("D1_SRC", "")
        out = {}
        miss = missing_tools("run", self.lite())
        out["tools"] = ("ok", "all present") if not miss else ("todo", "missing: " + ", ".join(miss))
        out["folders"] = ("ok", "all set") if self.folders_ok() else ("todo", "choose your game folder on the Play tab")
        hosted = self.rb_hosted.isChecked()
        if servers_built(src, hosted):
            out["build"] = ("ok", "built")
        else:
            bm = missing_tools("build")
            out["build"] = ("todo", "not built" + (f" (needs {', '.join(bm)} first)" if bm else ""))
        out["prepare"] = ("ok", "done") if prepared(env, hosted) else ("todo", "not done")
        contained, low_ports = emu_contained(env)
        net = lab_up() and hosts_set()
        if hosted and contained:
            out["network"] = ("na", "not needed: this emulator carries its own network")
        else:
            out["network"] = ("ok", "set up") if net else ("todo", "not set up (needed after each restart)")
        out["config"] = ("ok", "done") if config_done(env) else ("todo", "not done" if not read_state(env).get("config_done") else "render size changed")
        if hosted and contained and low_ports:
            out["caps"] = ("na", "not needed: ports are moved above 1024")
        else:
            out["caps"] = ("ok", "open") if ports_ok() else ("todo", "closed (the Network step opens them too)")
        out["key"] = ("ok", "saved") if key_saved() else ("na" if self.rb_local.isChecked() else "todo", "not needed for local" if self.rb_local.isChecked() else "no key yet")
        return out

    def lite(self):
        return self.rb_hosted.isChecked() and emu_contained(read_env())[0]

    def refresh_all(self):
        busy = self.proc is not None
        st = self.step_state()
        marks = {"ok": ("✔", "#1f7a3a"), "todo": ("○", "#9a6a00"), "na": ("–", "#777777")}
        for key, (icon, detail, btn) in self.step_rows.items():
            s, d = st[key]
            m, c = marks[s]
            icon.setText(f"<span style='color:{c};font-size:18px'>{m}</span>")
            detail.setText(d)
            btn.setEnabled(not busy and self.script is not None)
            btn.setText("Redo" if s == "ok" else "Run")
        hosted = self.rb_hosted.isChecked()
        self.key_box.setVisible(hosted and not key_saved())
        if REL and read_env().get("D1_USE_OWN") != "1":
            for w_ in self.build_row_widgets:
                w_.setVisible(False)
        todo = [k for k, (s, _) in st.items() if s == "todo" and (hosted or k not in ("caps", "key"))]
        names = {"tools": "system tools", "folders": "folders", "build": "build the servers", "prepare": "prepare the game files",
                 "network": "network", "config": "emulator settings", "caps": "relay permission", "key": "tester key"}
        self.todo_label.setText("Still to do before Play: " + ", ".join(names[k] for k in todo) + "." if todo else "Everything is set up.")
        self.play_btn.setEnabled(not busy and self.script is not None)
        self.stop_btn.setEnabled(busy)
        self.bar.setRange(0, 0 if busy else 1)
        self.update_key_state()
        if self.runs.count() == 0:
            self.refresh_runs()

    # ---------------------------------------------------------------- running things
    def enqueue(self, items, on_done=None):
        if not self.script:
            QMessageBox.warning(self, "d1-linux.sh", "d1-linux.sh was not found next to this program.")
            return
        if self.proc is not None:
            QMessageBox.information(self, "Busy", "Something is already running. Stop it first.")
            return
        self.queue = list(items)
        self.on_done = on_done
        self.problem = None
        self.stopping = False
        self.next_step()

    def next_step(self):
        if not self.queue:
            self.proc = None
            self.current_label = ""
            self.ask_cache = None      # the password is not kept once the work is over
            self.refresh_all()
            return
        label, argv = self.queue.pop(0)
        self.current_label = label
        if label.startswith("Play"):
            self.last_play = (label, argv)
        self.say(f"\n=== {label} ===")
        self.set_banner(label + "...", "info")
        p = QProcess(self)
        env = QProcessEnvironment.systemEnvironment()
        env.insert("SUDO_ASKPASS", self.helper)
        env.insert("D1_ASKPASS_SOCK", self.sock_path)
        env.insert("PATH", f"{Path.home()}/.cargo/bin:" + env.value("PATH") + ":/usr/sbin:/sbin")
        p.setProcessEnvironment(env)
        p.setWorkingDirectory(str(self.script.parent))
        p.setProcessChannelMode(QProcess.ProcessChannelMode.MergedChannels)
        p.readyReadStandardOutput.connect(self.on_output)
        p.finished.connect(self.on_finished)
        p.errorOccurred.connect(lambda e: self.say(f"could not start: {e}"))
        self.proc = p
        p.start(argv[0], argv[1:])
        self.refresh_all()

    def on_output(self):
        if self.proc is None:
            return
        text = bytes(self.proc.readAllStandardOutput()).decode(errors="replace")
        for line in text.splitlines():
            if line.startswith("run folder:"):
                self.last_run_folder = line.split(":", 1)[1].strip()
                self.refresh_runs()
            fm = friendly(line)
            if fm:
                self.problem = fm
                if "Waiting and retrying" in fm[1]:
                    self.set_banner(f"{fm[0]} {fm[1]}", "warn")
            pm = progress_for(line)
            if pm:
                self.set_banner(pm, "info")
            self.say(line)

    def on_finished(self, code, _status):
        self.say(f"--- finished (exit {code})")
        label = self.current_label
        self.proc = None
        if self.stopping:
            self.queue = []
            self.set_banner("Stopped.", "info")
        elif code == 75 and label.startswith("Play") and self.full_retries < 8:
            # d1-linux.sh exits 75 when every place on the project's servers is taken
            self.queue = []
            self.full_retries += 1
            self.set_banner(f"The hosted servers are full. Trying again in 30 seconds (attempt {self.full_retries} of 8)...", "warn")
            item = self.last_play
            QTimer.singleShot(30000, lambda: self.retry_play(item))
        elif code != 0:
            self.queue = []
            title, advice = self.problem or (f"\"{label}\" did not finish (exit {code}).",
                                             "Open Help / Diagnostics and copy the bug report.")
            self.set_banner(f"{title} {advice}", "bad")
            self.show_log.setChecked(True)
            QMessageBox.warning(self, "Problem", f"{title}\n\n{advice}")
        elif label.startswith("Play"):
            self.set_banner("The game was closed.", "ok")
        # remember what the steps achieved
        if code == 0 and label == "Emulator settings":
            self.after_config()
        if not self.queue and self.on_done and code == 0:
            cb, self.on_done = self.on_done, None
            cb()
        self.next_step()

    def retry_play(self, item):
        if self.proc is None and not self.stopping and self.full_retries and not self.queue:
            self.enqueue([item])

    def after_config(self):
        env = read_env()
        write_state(env, config_done=int(time.time()), size=size_key(env))

    # ---------------------------------------------------------------- step actions
    def act_tools(self):
        miss = missing_tools("run", self.lite())
        if not miss:
            QMessageBox.information(self, "System tools", "All the small tools are installed.")
            return
        if not self.mgr:
            QMessageBox.warning(self, "System tools", "Install these with your package manager: " + ", ".join(miss))
            return
        pk = packages_for(miss, self.mgr)
        if QMessageBox.question(self, "System tools", f"Install {', '.join(pk)}? You will be asked for your password.") == QMessageBox.StandardButton.Yes:
            self.enqueue([("Install system tools", install_command(pk, self.mgr))])

    def act_folders(self):
        self.tabs.setCurrentIndex(0)
        self.choose_game()

    def act_key(self):
        self.tabs.setCurrentIndex(0)
        (self.play_key if self.key_box.isVisible() else self.key_edit).setFocus()

    def act_build(self):
        bm = missing_tools("build")
        items = []
        if bm:
            if not self.mgr:
                QMessageBox.warning(self, "Build", "Install these first: " + ", ".join(bm) + " (Rust's cargo, protobuf compiler, libatomic).")
                return
            items.append(("Install build tools", install_command(packages_for(bm, self.mgr), self.mgr)))
        items.append(self.build_item())
        self.enqueue(items)

    def build_item(self):
        """cargo build in the source's server folder (d1-linux.sh builds nothing itself)."""
        src = read_env().get("D1_SRC", "")
        return ("Build the servers", ["env", "RUSTFLAGS=-C link-arg=-latomic", "cargo", "build", "--release",
                                      "--manifest-path", str(Path(src) / "ps4" / "d1-server" / "Cargo.toml")])

    def act_prepare(self):
        if not self.folders_ok():
            self.act_folders()
            self.set_banner("Choose your game folder first.", "warn")
            return
        hosted = self.rb_hosted.isChecked()
        self.enqueue([("Prepare the game files", self.script_cmd("prepare", "hosted") if hosted else self.script_cmd("prepare"))])

    def act_network(self):
        self.enqueue([("Network", self.script_cmd("net-up"))])

    def act_config(self):
        self.enqueue([("Emulator settings", self.script_cmd("config"))])

    def act_caps(self):
        self.enqueue([("Ports 80 and 443", self.script_cmd("net-up", "ports"))])

    def plan(self, hosted):
        """The steps that are missing, in order, as (label, argv). Folders and the key need the user: not planned."""
        env = read_env()
        src = env.get("D1_SRC", "")
        st = self.step_state()
        items = []
        miss = missing_tools("run", self.lite())
        if miss and self.mgr:
            items.append(("Install system tools", install_command(packages_for(miss, self.mgr), self.mgr)))
        if st["build"][0] == "todo":
            bm = missing_tools("build")
            if bm and self.mgr:
                items.append(("Install build tools", install_command(packages_for(bm, self.mgr), self.mgr)))
            items.append(self.build_item())
        if st["prepare"][0] == "todo":
            items.append(("Prepare the game files", self.script_cmd("prepare", "hosted") if hosted else self.script_cmd("prepare")))
        if st["network"][0] == "todo":
            items.append(("Network", self.script_cmd("net-up")))   # also opens the low ports; 'na' (contained emulator, project's servers) is skipped
        elif st["caps"][0] == "todo":
            items.append(("Ports 80 and 443", self.script_cmd("net-up", "ports")))
        if st["config"][0] == "todo":
            items.append(("Emulator settings", self.script_cmd("config")))
        return items

    def blockers(self, hosted):
        out = []
        env = read_env()
        if not check_game(env.get("D1_GAME", "")):
            out.append("Choose your game folder (the Choose... button on the Play tab).")
        elif not check_update(env.get("D1_UPDATE", ""), env.get("D1_GAME", "")):
            out.append("The update folder on the Settings tab was not found. Fix it or leave it blank.")
        elif not self.folders_ok():
            out.append("The source or emulator folder is wrong: see the Settings tab.")
        if hosted and not key_saved():
            out.append("Paste your tester key on the Play tab and press Save key.")
        return out

    def on_setup_all(self):
        hosted = self.rb_hosted.isChecked()
        bl = self.blockers(hosted)
        if bl:
            QMessageBox.information(self, "Before we start", "\n".join(bl))
            self.tabs.setCurrentIndex(0)
            return
        items = self.plan(True)
        if not items:
            QMessageBox.information(self, "Setup", "Everything is already set up.")
            return
        if QMessageBox.question(self, "Set up everything", "This will run:\n\n  " + "\n  ".join(l for l, _ in items)
                                + "\n\nYou may be asked for your password. Continue?") == QMessageBox.StandardButton.Yes:
            self.enqueue(items)

    # ---------------------------------------------------------------- Play and Stop
    def on_play(self):
        hosted = self.rb_hosted.isChecked()
        session = self.session.currentData()
        self.qs.setValue("servers", "hosted" if hosted else "local")
        self.qs.setValue("session", session)
        bl = self.blockers(hosted)
        if bl:
            QMessageBox.information(self, "Before we start", "\n".join(bl))
            self.tabs.setCurrentIndex(0)
            return
        self.full_retries = 0
        items = self.plan(hosted)
        if items:
            if QMessageBox.question(self, "One-time setup", "Some setup is still needed before the game can start:\n\n  "
                                    + "\n  ".join(l for l, _ in items) + "\n\nDo it now, then start the game? "
                                    "You may be asked for your password.") != QMessageBox.StandardButton.Yes:
                return
        if hosted:
            items.append((f"Play: project's servers, {session}", self.script_cmd("hosted", session)))
        else:
            items.append((f"Play: local servers, {session}", self.script_cmd("run", session)))
        self.enqueue(items)

    def on_stop(self):
        if self.proc is None:
            return
        self.queue = []
        self.stopping = True
        self.set_banner("Stopping...", "info")
        self.say("--- stopping (this closes the game and the servers)")
        self.proc.terminate()   # the script's trap stops everything it started
        QTimer.singleShot(15000, lambda: self.proc is not None and self.proc.kill())

    # ---------------------------------------------------------------- diagnostics tab
    def runs_dir(self):
        return data_dir() / "runs"

    def refresh_runs(self):
        self.runs.clear()
        d = self.runs_dir()
        if d.is_dir():
            for p in sorted((x for x in d.iterdir() if x.is_dir()), reverse=True)[:30]:
                kind = "project's servers" if p.name.endswith("-hosted") else "local servers"
                self.runs.addItem(f"{p.name}   ({kind})")
                self.runs.item(self.runs.count() - 1).setData(Qt.ItemDataRole.UserRole, str(p))

    def selected_run(self):
        it = self.runs.currentItem() or (self.runs.item(0) if self.runs.count() else None)
        return it.data(Qt.ItemDataRole.UserRole) if it else None

    def copy_report(self):
        run = self.selected_run()
        text = build_report(run, read_env())
        QGuiApplication.clipboard().setText(text)
        if run:
            try:
                (Path(run) / "bug-report.txt").write_text(text)
            except OSError:
                pass
        QMessageBox.information(self, "Bug report", "The report is on your clipboard. Paste it into a message to the project.\n"
                                "Keys, server addresses and your home folder name have been removed.")

    def open_selected_run(self):
        run = self.selected_run() or self.last_run_folder
        if run and Path(run).is_dir():
            QDesktopServices.openUrl(QUrl.fromLocalFile(run))

    def cleanup_runs(self):
        d = self.runs_dir()
        if not d.is_dir():
            return
        old = sorted((x for x in d.iterdir() if x.is_dir()), reverse=True)[5:]
        if not old:
            QMessageBox.information(self, "Clean up", "Nothing to delete.")
            return
        size = sum(f.stat().st_size for o in old for f in o.rglob("*") if f.is_file())
        if QMessageBox.question(self, "Clean up", f"Delete {len(old)} older run folders ({size // 1_000_000} MB)?") == QMessageBox.StandardButton.Yes:
            for o in old:
                shutil.rmtree(o, ignore_errors=True)
            self.refresh_runs()

    def add_desktop_entry(self):
        d = Path.home() / ".local" / "share" / "applications"
        d.mkdir(parents=True, exist_ok=True)
        entry = d / "d1-reimagined.desktop"
        entry.write_text("[Desktop Entry]\nType=Application\nName=D1 Reimagined\nComment=Destiny 1 launcher\n"
                         f"Exec={shlex.quote(sys.executable)} {shlex.quote(str(Path(__file__).resolve()))}\n"
                         "Icon=applications-games\nTerminal=false\nCategories=Game;\n")
        QMessageBox.information(self, "Application menu", f"Added. It may take a moment to show up in the menu.\n{entry}")

    # ---------------------------------------------------------------- the sudo password dialog
    def on_ask(self):
        conn = self.server.nextPendingConnection()
        conn.waitForReadyRead(2000)
        pid, _, prompt = bytes(conn.readAll()).decode(errors="replace").strip().partition("\t")
        prompt = prompt or "Password:"
        if self.ask_cache is not None and pid == self.ask_pid:
            self.ask_cache = None       # the same sudo asks again: the password was wrong
        if self.ask_cache is None:
            pw, ok = QInputDialog.getText(self, "Administrator password", prompt, QLineEdit.EchoMode.Password)
            self.ask_cache = pw if ok else None
        self.ask_pid = pid
        conn.write(((self.ask_cache or "") + "\n").encode())
        conn.flush()
        conn.disconnectFromServer()

    def closeEvent(self, event):
        if self.proc is not None:
            if QMessageBox.question(self, "Quit", "The game and servers are running. Stop them and quit?") != QMessageBox.StandardButton.Yes:
                event.ignore()
                return
            self.queue = []
            self.stopping = True
            self.proc.terminate()
            self.proc.waitForFinished(15000)
        self.qs.setValue("geometry", self.saveGeometry())
        self.ask_cache = None
        try:
            for f in self.tmp.iterdir():
                f.unlink()
            self.tmp.rmdir()
        except OSError:
            pass
        event.accept()


def main():
    app = QApplication(sys.argv)
    w = Launcher()
    w.show()
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
