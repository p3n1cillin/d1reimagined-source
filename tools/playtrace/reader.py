# SPDX-License-Identifier: GPL-2.0-or-later
"""Streaming reader for d1-playtrace v1.

Records come out in file order (which is time order) from iter_records(); nothing is held in memory
except what the caller keeps. A last line cut off by a crash is dropped and reported in ReadInfo.
Unknown '#' header lines, unknown line types and unknown E kinds are ignored (forward compatible).
"""
from dataclasses import dataclass, field
from typing import Iterator, List, NamedTuple, Optional, Union

MAGIC = 'd1-playtrace'
SUPPORTED_VERSION = '1'
SAMPLE_FIELDS = 17   # t frame ft btn lx ly rx ry l2 r2 act mdx mdy x y z yaw


class TraceError(Exception):
    """The file is not a d1-playtrace v1 file."""


class Sample(NamedTuple):
    t: int
    frame: int
    ft: Optional[float]
    btn: int
    lx: int
    ly: int
    rx: int
    ry: int
    l2: int
    r2: int
    act: int
    mdx: int
    mdy: int
    x: Optional[float]
    y: Optional[float]
    z: Optional[float]
    yaw: Optional[float]


class Event(NamedTuple):
    t: int
    kind: str
    text: str


@dataclass
class ReadInfo:
    """Filled in while iterating; complete once the iterator is exhausted."""
    header: dict = field(default_factory=dict)
    columns: List[str] = field(default_factory=list)
    truncated: bool = False
    truncated_line: str = ''
    bad_lines: int = 0
    bad_examples: List[str] = field(default_factory=list)
    lines: int = 0


Record = Union[Sample, Event]


def _opt_float(tok: str) -> Optional[float]:
    return None if tok == '-' else float(tok)


def parse_sample(line: str) -> Sample:
    p = line.split()
    if len(p) < SAMPLE_FIELDS + 1 or p[0] != 'S':
        raise ValueError('sample needs %d fields' % SAMPLE_FIELDS)
    return Sample(int(p[1]), int(p[2]), _opt_float(p[3]), int(p[4], 16),
                  int(p[5]), int(p[6]), int(p[7]), int(p[8]), int(p[9]), int(p[10]),
                  int(p[11], 16), int(p[12]), int(p[13]),
                  _opt_float(p[14]), _opt_float(p[15]), _opt_float(p[16]), _opt_float(p[17]))


def parse_event(line: str) -> Event:
    p = line.split(' ', 3)
    if len(p) < 3 or p[0] != 'E' or not p[2]:
        raise ValueError('event needs time and kind')
    return Event(int(p[1]), p[2], p[3] if len(p) > 3 else '')


def iter_records(path, info: Optional[ReadInfo] = None) -> Iterator[Record]:
    """Yield Sample and Event records from the file at `path`. Raises TraceError on a bad header."""
    if info is None:
        info = ReadInfo()
    magic_seen = False
    with open(path, 'r', encoding='utf-8-sig', errors='replace', newline='\n') as f:
        for raw in f:
            info.lines += 1
            complete = raw.endswith('\n')
            line = raw.rstrip('\n')
            if line.endswith('\r'):
                line = line[:-1]
            if not line:
                continue
            if not magic_seen:
                parts = line.split()
                if len(parts) < 3 or parts[0] != '#' or parts[1] != MAGIC:
                    raise TraceError('not a d1-playtrace file (first line: %r)' % line[:40])
                if parts[2] != SUPPORTED_VERSION:
                    raise TraceError('unsupported d1-playtrace version %s' % parts[2])
                info.header[MAGIC] = parts[2]
                magic_seen = True
                continue
            c = line[0]
            if c == '#':
                parts = line[1:].strip().split(' ', 1)
                if parts and parts[0]:
                    info.header[parts[0]] = parts[1].strip() if len(parts) > 1 else ''
                continue
            if c == 'H' and line[1:2] in ('', ' '):
                info.columns = line.split()[1:]
                continue
            try:
                if c == 'S' and line[1:2] == ' ':
                    rec = parse_sample(line)
                elif c == 'E' and line[1:2] == ' ':
                    rec = parse_event(line)
                else:
                    continue    # unknown line type
            except ValueError:
                if not complete:
                    info.truncated, info.truncated_line = True, line
                else:
                    info.bad_lines += 1
                    if len(info.bad_examples) < 5:
                        info.bad_examples.append('line %d: %s' % (info.lines, line[:60]))
                continue
            if not complete and not (isinstance(rec, Event) and rec.kind == 'stop'):
                # parsed, but the writer may have been cut inside the last field: do not trust it
                info.truncated, info.truncated_line = True, line
                continue
            yield rec
    if not magic_seen:
        raise TraceError('empty file')


def read_trace(path):
    """Load a whole trace: (info, samples, events). Prefer iter_records() for big files."""
    info = ReadInfo()
    samples, events = [], []
    for rec in iter_records(path, info):
        (samples if isinstance(rec, Sample) else events).append(rec)
    return info, samples, events
