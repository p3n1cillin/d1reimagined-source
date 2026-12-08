# SPDX-License-Identifier: GPL-2.0-or-later
"""d1paths - where the local D1 lab files live, without hardcoding anyone's machine.

Every location resolves lazily, so importing this module never fails. Sources, first match wins:

  1. an environment variable (D1_ROOT, D1_TOOLS, ...);
  2. for a packaged tester release (RELEASE.txt at root), the release's own bundled
     bin/shadPS4 and bin/servers;
  3. the same name, lowercase without the D1_ prefix ("root", "tools", ...), in the per-user
     config file: %APPDATA%\\d1reimagined\\paths.json on Windows,
     ${XDG_CONFIG_HOME:-~/.config}/d1reimagined/paths.json elsewhere (D1_PATHS_CONFIG overrides);
  4. the default, relative to another location (below).

  root         D1_ROOT         (required unless every location you use is set directly)
  tools        D1_TOOLS        root/tools
  shadps4      D1_SHADPS4      tools/shadPS4/0.19.0
  liborbispkg  D1_LIBORBISPKG  tools/liborbispkg/0.2.245
  third_party  D1_THIRD_PARTY  root/third-party (other people's code and data, read-only inputs)
  workspace    D1_WORKSPACE    root/d1preservation-main
  staging      D1_STAGING      workspace/cfw-staging
  pkg_dir      D1_PKG_DIR      root/01.29/d1shad
  fixtures     D1_FIXTURES     this repository's ps4/fixtures/56578 (served characters, mission lists)
  game         D1_GAME         no default: a tester's own dump folder (eboot.bin, sce_sys/param.sfo,
                               packages/); setting it switches the scripts to tester mode
  server_bin   D1_SERVER_BIN   no default: folder of prebuilt d1-responder, d1-activity-host,
                               shadnet-server, d1-oracle and d1-pkg; when set, nothing runs cargo
  manifest     D1_MANIFEST     root/manifests/later-56578-full_en.bin (the served manifest file)
  eboot        D1_EBOOT        the plain ELF the servers read: later-56578-eboot.elf beside the manifest

Use from a sibling script (works under `python -I`, which drops the script directory):

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import d1paths
    log = d1paths.shadps4() / 'user' / 'log' / 'shad_log.txt'

`python d1paths.py` prints every location and where it came from; `python d1paths.py staging`
prints one (as a forward-slash path, for shell scripts). D1Paths.ps1 is the
PowerShell twin and must resolve the same way.
"""
import json, os, sys
from pathlib import Path

# name -> (parent location or None, default path below the parent)
LOCATIONS = {
    'root': (None, None),
    'tools': ('root', 'tools'),
    'shadps4': ('tools', 'shadPS4/0.19.0'),
    'liborbispkg': ('tools', 'liborbispkg/0.2.245'),
    'third_party': ('root', 'third-party'),
    'workspace': ('root', 'd1preservation-main'),
    'staging': ('workspace', 'cfw-staging'),
    'pkg_dir': ('root', '01.29/d1shad'),
    # 'repo': below this repository (two folders up from tools/ps4_setup), not below the root.
    'fixtures': ('repo', 'ps4/fixtures/56578'),
    # No default and no D1_ROOT needed: unset raises D1PathError (use is_set()).
    'game': ('none', None),
    'server_bin': ('none', None),
    'manifest': ('root', 'manifests/later-56578-full_en.bin'),
    'eboot': ('manifest', 'later-56578-eboot.elf'),   # beside the manifest file
}
REPO = Path(__file__).resolve().parents[2]


class D1PathError(SystemExit):
    """A location could not be resolved. Exits with the message when uncaught."""


def env_name(name):
    return 'D1_' + name.upper()


def config_file():
    explicit = os.environ.get('D1_PATHS_CONFIG')
    if explicit:
        return Path(explicit)
    if os.name == 'nt':
        base = os.environ.get('APPDATA') or os.path.join(os.path.expanduser('~'), 'AppData', 'Roaming')
    else:
        base = os.environ.get('XDG_CONFIG_HOME') or os.path.join(os.path.expanduser('~'), '.config')
    return Path(base) / 'd1reimagined' / 'paths.json'


def _config():
    path = config_file()
    try:
        with open(path, encoding='utf-8-sig') as f:
            data = json.load(f)
    except FileNotFoundError:
        return {}
    except (OSError, ValueError) as e:
        raise D1PathError(f'd1paths: cannot read {path}: {e}')
    if not isinstance(data, dict):
        raise D1PathError(f'd1paths: {path} must hold a JSON object, e.g. {{"root": "D:/Games/D1"}}')
    return data


def _clean(value):
    return Path(os.path.abspath(os.path.expanduser(os.path.expandvars(str(value)))))


def resolve(name):
    """Return (Path, source) for a location; source is 'env', 'release', 'config' or 'default'."""
    if name not in LOCATIONS:
        raise KeyError(f'unknown D1 location {name!r} (known: {", ".join(LOCATIONS)})')
    value = os.environ.get(env_name(name))
    if value:
        return _clean(value), 'env'
    # A packaged tester release (RELEASE.txt at root) carries its own bundled emulator and servers;
    # prefer them over stale paths recorded in paths.json by an earlier release.
    if (REPO / 'RELEASE.txt').is_file():
        if name == 'shadps4':
            cand = REPO / 'bin' / 'shadPS4'
            exe = 'shadPS4.exe' if os.name == 'nt' else 'shadPS4'
            if (cand / exe).is_file():
                return cand, 'release'
        if name == 'server_bin':
            cand = REPO / 'bin' / 'servers'
            if cand.is_dir():
                return cand, 'release'
    value = _config().get(name)
    if value:
        return _clean(value), 'config'
    parent, below = LOCATIONS[name]
    if parent == 'repo':
        return REPO.joinpath(*below.split('/')), 'default'
    if parent == 'manifest':
        return resolve('manifest')[0].parent / below, 'default'
    if name == 'manifest' and is_set('game') and not is_set('root'):
        # Tester mode (D1_GAME set, no root): a manifests folder beside paths.json, as D1Paths.ps1 does.
        return Path(os.path.abspath(config_file())).parent / 'manifests' / 'later-56578-full_en.bin', 'default'
    if parent == 'none':
        raise D1PathError(f'd1paths: {name} is not set. Set the environment variable {env_name(name)} '
                          f'or the "{name}" key in {config_file()}.')
    if parent is None:
        raise D1PathError(
            'd1paths: the D1 root folder is not set. Either set the environment variable D1_ROOT\n'
            '(e.g. D1_ROOT=D:/Games/D1), or create ' + str(config_file()) + ' containing\n'
            '{"root": "D:/Games/D1"} (see tools/ps4_setup/paths.example.json). Individual locations\n'
            'can be set the same way: ' + ', '.join(env_name(n) for n in LOCATIONS if LOCATIONS[n][0]) + '.')
    if name == 'staging' and is_set('game') and not is_set('workspace'):
        # Tester mode (D1_GAME set, no lab workspace): runs write beside paths.json.
        return Path(os.path.abspath(config_file())).parent / 'staging', 'default'
    return resolve(parent)[0].joinpath(*below.split('/')), 'default'


def get(name):
    return resolve(name)[0]


def root(): return get('root')
def tools(): return get('tools')
def shadps4(): return get('shadps4')
def liborbispkg(): return get('liborbispkg')
def third_party(): return get('third_party')
def workspace(): return get('workspace')
def staging(): return get('staging')
def pkg_dir(): return get('pkg_dir')
def fixtures(): return get('fixtures')
def game(): return get('game')
def server_bin(): return get('server_bin')
def manifest(): return get('manifest')
def eboot(): return get('eboot')


def is_set(name):
    """True when the location resolves (set, or has a default); never raises."""
    try:
        resolve(name)
        return True
    except SystemExit:
        return False


def main():
    if len(sys.argv) > 1:   # `python d1paths.py staging [child]`: print one location (for shell scripts)
        print(get(sys.argv[1]).joinpath(*sys.argv[2:]).as_posix())
        return 0
    print(f'config file: {config_file()}' + ('' if config_file().is_file() else ' (absent)'))
    failed = False
    for name in LOCATIONS:
        try:
            path, source = resolve(name)
        except D1PathError as e:
            print(f'{name:12} {env_name(name):15} unresolved')
            if LOCATIONS[name][0] != 'none':
                failed = e
            continue
        print(f'{name:12} {env_name(name):15} {source:8} {path}')
    if failed:
        print(failed.code, file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
