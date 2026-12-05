# SPDX-License-Identifier: GPL-2.0-or-later
"""Progress charts and block maps generated from the whole-game coverage register.

Usage:
  python tools/progress/d1-progress.py                  regenerate docs/PROGRESS.md and docs/progress/*.svg
  python tools/progress/d1-progress.py --check          write nothing; exit 1 and list stale files if any differ
  python tools/progress/d1-progress.py --record [--date YYYY-MM-DD] [--source TEXT]
                                                        append a row to ps4/status/progress-history.tsv when the
                                                        counts differ from the last row (same date: replace it)

Input is ps4/status/coverage.tsv and ps4/status/progress-history.tsv. Output is byte-deterministic: no clock, stable
ordering, at most one decimal in any number, LF line endings. Standard library only.
"""
import argparse
import csv
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr

ROOT = Path(__file__).resolve().parent.parent.parent
REGISTER = ROOT / "ps4" / "status" / "coverage.tsv"
HISTORY = ROOT / "ps4" / "status" / "progress-history.tsv"
DOC = ROOT / "docs" / "PROGRESS.md"
IMG = ROOT / "docs" / "progress"

STATES = ["works in game", "partial", "offline only", "stub", "missing"]
HISTORY_COLS = (["date", "source"] + ["a_" + k for k in ("works", "partial", "offline", "stub", "missing")]
                + ["s_" + k for k in ("works", "partial", "offline", "stub", "missing")])
KINDS = [  # (kind, plural label)
    ("story", "Story missions"), ("strike", "Strikes"), ("raid", "Raids"), ("crucible", "Crucible"),
    ("patrol", "Patrols"), ("social", "Social spaces"), ("cinematic", "Cinematics"), ("quest", "Quests"),
    ("strike-playlist", "Strike playlists"), ("arena", "Arenas"), ("credits", "Credits"),
]
HEADLINE = "Progress to 100%: every Destiny 1 activity working in game"
FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'

LIGHT = dict(surface="#fcfcfb", ink="#0b0b0b", ink2="#52514e", muted="#898781", base="#c3c2b7", grid="#e1e0d9",
             fills=["#104281", "#256abf", "#5598e7", "#86b6ef", "#e1e0d9"], stroke="#c3c2b7")
DARK = dict(surface="#1a1a19", ink="#f0efec", ink2="#c3c2b7", muted="#898781", base="#383835", grid="#2c2c2a",
            fills=["#cde2fb", "#86b6ef", "#3987e5", "#1c5cab", "#2c2c2a"], stroke="#383835")


def num(v):
    s = ("%.1f" % v).rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def pct(n, total):
    return num(100.0 * n / total) if total else "0"


def lum(hexc):
    def ch(i):
        c = int(hexc[1 + 2 * i:3 + 2 * i], 16) / 255.0
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(0) + 0.7152 * ch(1) + 0.0722 * ch(2)


def text_on(fill):
    lf = lum(fill)
    cw = 1.05 / (lf + 0.05)
    cb = (lf + 0.05) / (lum("#0b0b0b") + 0.05)
    return "#ffffff" if cw >= cb else "#0b0b0b"


# ---------------------------------------------------------------- data

def read_tsv(path):
    comments, lines = [], []
    with open(path, encoding="utf8", newline="") as f:
        for ln in f:
            (comments if ln.startswith("#") else lines).append(ln)
    return comments, list(csv.DictReader(lines, delimiter="\t"))


def load_register():
    comments, rows = read_tsv(REGISTER)
    acts = [r for r in rows if r["scope"] == "activity"]
    syss = [r for r in rows if r["scope"] == "system"]
    return comments, acts, syss


def count_states(rows):
    return [sum(1 for r in rows if r["state"] == s) for s in STATES]


def counts_row(acts, syss):
    return count_states(acts) + count_states(syss)


def load_history():
    _, rows = read_tsv(HISTORY)
    return rows


def hist_counts(row):
    return [int(row[c]) for c in HISTORY_COLS[2:]]


# ---------------------------------------------------------------- svg helpers

class Svg:
    def __init__(self, width, label, desc):
        self.w, self.label, self.desc = width, label, desc
        self.parts = []

    def add(self, s):
        self.parts.append(s)

    def text(self, x, y, s, cls="ink", size=12, anchor="start", weight=None):
        w = ' font-weight="%s"' % weight if weight else ""
        a = ' text-anchor="%s"' % anchor if anchor != "start" else ""
        self.add('<text x="%s" y="%s" class="%s" font-size="%s"%s%s>%s</text>'
                 % (num(x), num(y), cls, size, a, w, escape(s)))

    def render(self, height):
        css = []
        for mode, pal in (("", LIGHT), ("dark", DARK)):
            v = ["--surface:%s" % pal["surface"], "--ink:%s" % pal["ink"], "--ink2:%s" % pal["ink2"],
                 "--muted:%s" % pal["muted"], "--base:%s" % pal["base"], "--grid:%s" % pal["grid"],
                 "--stroke:%s" % pal["stroke"]]
            for i, c in enumerate(pal["fills"]):
                v.append("--s%d:%s" % (i, c))
                v.append("--t%d:%s" % (i, text_on(c)))
            body = ";".join(v)
            css.append(":root{%s}" % body if not mode else
                       "@media (prefers-color-scheme: dark){:root{%s}}" % body)
        style = "\n".join(css) + "\n" + "\n".join(
            [".ink{fill:var(--ink)}.ink2{fill:var(--ink2)}.mut{fill:var(--muted)}.bg{fill:var(--surface)}",
             ".grid{stroke:var(--grid);stroke-width:1;fill:none}.axis{stroke:var(--base);stroke-width:1;fill:none}"]
            + [".f%d{fill:var(--s%d)}.t%d{fill:var(--t%d)}" % (i, i, i, i) for i in range(5)]
            + [".f4{stroke:var(--stroke);stroke-width:1}"])
        head = ('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d" role="img" '
                'aria-label=%s font-family=%s>\n<title>%s</title>\n<desc>%s</desc>\n<style>\n%s\n</style>\n'
                '<rect class="bg" width="%d" height="%d"/>\n'
                % (self.w, height, self.w, height, quoteattr(self.label), quoteattr(FONT), escape(self.label),
                   escape(self.desc), style, self.w, height))
        return head + "\n".join(self.parts) + "\n</svg>\n"


def seg_path(x, y, w, h, left, right, r=4.0):
    rl = min(r, w / 2.0) if left else 0
    rr = min(r, w / 2.0) if right else 0
    d = "M%s,%s H%s" % (num(x + rl), num(y), num(x + w - rr))
    if rr:
        d += " A%s,%s 0 0 1 %s,%s" % (num(rr), num(rr), num(x + w), num(y + rr))
    d += " V%s" % num(y + h - rr)
    if rr:
        d += " A%s,%s 0 0 1 %s,%s" % (num(rr), num(rr), num(x + w - rr), num(y + h))
    d += " H%s" % num(x + rl)
    if rl:
        d += " A%s,%s 0 0 1 %s,%s" % (num(rl), num(rl), num(x), num(y + h - rl))
    d += " V%s" % num(y + rl)
    if rl:
        d += " A%s,%s 0 0 1 %s,%s" % (num(rl), num(rl), num(x + rl), num(y))
    return d + " Z"


def stacked_bar(svg, x, y, width, h, counts, noun, what, gap=2):
    total = sum(counts)
    present = [i for i, c in enumerate(counts) if c]
    usable = width - gap * (len(present) - 1)
    cx = x
    for n, i in enumerate(present):
        w = max(usable * counts[i] / total, 1.0)
        tip = "%s: %d of %d %s (%s%%)" % (STATES[i], counts[i], total, noun, pct(counts[i], total))
        svg.add('<path class="f%d" d="%s"><title>%s</title></path>'
                % (i, seg_path(cx, y, w, h, n == 0, n == len(present) - 1), escape(tip)))
        label = str(counts[i])
        if w >= len(label) * 7 + 10:
            svg.add('<text x="%s" y="%s" class="t%d" font-size="12" text-anchor="middle" pointer-events="none">%s</text>'
                    % (num(cx + w / 2), num(y + h / 2 + 4), i, label))
        cx += w + gap


def legend(svg, x, y, step, counts=None, noun=None):
    for i, s in enumerate(STATES):
        lx = x + i * step
        svg.add('<rect class="f%d" x="%s" y="%s" width="12" height="12" rx="2"/>' % (i, num(lx), num(y)))
        t = s if counts is None else "%s %d (%s%%)" % (s, counts[i], pct(counts[i], sum(counts)))
        svg.text(lx + 18, y + 10, t, "ink2", 12)


def summary_sentence(counts, noun, one):
    total = sum(counts)
    return "%d of %d %s %s in game; %d work in game or partly." % (
        counts[0], total, noun, "works" if counts[0] == 1 else "work", counts[0] + counts[1]) if one else \
        "%d of %d %s %s in game; %d work in game or partly." % (
            counts[0], total, noun, "works" if counts[0] == 1 else "work", counts[0] + counts[1])


def count_desc(counts):
    return ", ".join("%s %d" % (s, c) for s, c in zip(STATES, counts))


# ---------------------------------------------------------------- charts

def chart_overall(acts, syss):
    ac, sc = count_states(acts), count_states(syss)
    desc = ("Activities (%d): %s. Systems (%d): %s." % (len(acts), count_desc(ac), len(syss), count_desc(sc)))
    s = Svg(880, HEADLINE, desc)
    s.text(20, 36, HEADLINE, "ink", 18, weight="bold")
    for n, (name, counts, noun) in enumerate((("Activities (%d)" % len(acts), ac, "activities"),
                                              ("Systems (%d)" % len(syss), sc, "systems"))):
        y = 76 + n * 72
        s.text(20, y, name, "ink", 13, weight="bold")
        stacked_bar(s, 20, y + 10, 840, 32, counts, noun, name)
    legend(s, 20, 222, 172, ac)
    s.text(20, 268, summary_sentence(ac, "activities", True), "ink", 13)
    s.text(20, 290, summary_sentence(sc, "systems", False), "ink2", 13)
    s.text(20, 312, "Legend percentages are of activities. Source: ps4/status/coverage.tsv.", "mut", 11)
    return s.render(332)


def chart_by_kind(acts):
    desc = "Activities by kind, one stacked bar each: " + "; ".join(
        "%s (%d): %s" % (lab, sum(1 for r in acts if r["kind"] == k),
                         count_desc(count_states([r for r in acts if r["kind"] == k]))) for k, lab in KINDS) + "."
    s = Svg(880, "Activities by kind, split by state", desc)
    s.text(20, 36, "Activities by kind, split by state", "ink", 18, weight="bold")
    y = 66
    for k, lab in KINDS:
        rows = [r for r in acts if r["kind"] == k]
        s.text(20, y + 16, "%s (%d)" % (lab, len(rows)), "ink", 13)
        stacked_bar(s, 220, y, 640, 22, count_states(rows), "activities", lab)
        y += 34
    legend(s, 20, y + 14, 150)
    return s.render(y + 44)


def chart_block_map(acts):
    cols, pitch, left = 60, 14, 20
    desc = "One square per activity row (%d), grouped by kind, ordered by activity index. States: %s." % (
        len(acts), count_desc(count_states(acts)))
    s = Svg(880, "Block map: one square per activity, by kind and state", desc)
    s.text(20, 36, "Block map: one square per activity", "ink", 18, weight="bold")
    legend(s, 20, 54, 150)
    y = 96
    for k, lab in KINDS:
        rows = sorted((r for r in acts if r["kind"] == k), key=lambda r: int(r["id"]))
        c = count_states(rows)
        head = "%s (%d): " % (lab, len(rows)) + ", ".join("%d %s" % (n, st) for n, st in zip(c, STATES) if n)
        s.text(20, y + 10, head, "ink", 12, weight="bold")
        y += 20
        for n, r in enumerate(rows):
            st = STATES.index(r["state"])
            x, yy = left + (n % cols) * pitch, y + (n // cols) * pitch
            s.add('<rect class="f%d" x="%d" y="%d" width="12" height="12" rx="2" data-state=%s data-id=%s>'
                  '<title>%s</title></rect>' % (st, x, yy, quoteattr(r["state"]), quoteattr(r["id"]),
                                                escape("%s %s: %s" % (r["id"], r["name"], r["state"]))))
        y += ((len(rows) + cols - 1) // cols) * pitch + 18
    return s.render(y + 4)


def truncate(name, limit=38):
    return name if len(name) <= limit else name[:limit - 1].rstrip() + "…"


def chart_systems(syss):
    desc = "%d system tiles coloured by state: %s." % (len(syss), count_desc(count_states(syss)))
    s = Svg(880, "Systems: game systems and activity systems by state", desc)
    s.text(20, 36, "Systems by state", "ink", 18, weight="bold")
    legend(s, 20, 54, 150)
    y = 96
    for title, prefix in (("Game systems", "sys-"), ("Activity systems", "act-")):
        rows = [r for r in syss if r["id"].startswith(prefix)]
        s.text(20, y + 10, "%s (%d)" % (title, len(rows)), "ink", 13, weight="bold")
        y += 22
        for n, r in enumerate(rows):
            x, yy = 10 + (n % 3) * 290, y + (n // 3) * 36
            st = STATES.index(r["state"])
            s.add('<g><rect class="f%d" x="%d" y="%d" width="280" height="28" rx="4"/>'
                  '<text x="%d" y="%d" class="t%d" font-size="13">%s</text>'
                  '<title>%s</title></g>' % (st, x, yy, x + 8, yy + 18, st, escape(truncate(r["name"].removeprefix("Activity systems: "))),
                                             escape("%s %s: %s" % (r["id"], r["name"], r["state"]))))
        y += ((len(rows) + 2) // 3) * 36 + 22
    return s.render(y)


def chart_history(hist):
    pts = [hist_counts(r)[:5] for r in hist]
    dates = [date.fromisoformat(r["date"]) for r in hist]
    total = sum(pts[-1])
    desc = "Activity counts by state at each history row. " + " ".join(
        "%s (%s): %s." % (r["date"], r["source"], count_desc(p)) for r, p in zip(hist, pts))
    s = Svg(880, "Activities by state over time", desc)
    s.text(20, 36, "Activities by state over time", "ink", 18, weight="bold")
    px0, px1, py0, py1 = 70, 580, 70, 270  # plot box; y grows downward
    span = (dates[-1] - dates[0]).days
    xs = [px0 + ((d - dates[0]).days / span if span else 0.5) * (px1 - px0) for d in dates]
    if not span:
        xs = [(px0 + px1) / 2.0] * len(dates)

    def yv(v):
        return py1 - (py1 - py0) * v / total

    step = 200
    ticks = list(range(0, total + 1, step))
    for t in ticks:
        s.add('<line class="%s" x1="%d" y1="%s" x2="%d" y2="%s"/>' % ("axis" if t == 0 else "grid", px0, num(yv(t)),
                                                                     px1, num(yv(t))))
        s.text(px0 - 8, yv(t) + 4, str(t), "mut", 11, "end")
    s.text(20, 62, "Activities (0 to %d)" % total, "ink2", 12)
    # layers stack from the bottom: works in game first
    cum = [[0] * len(pts) for _ in range(6)]
    for i in range(5):
        for j, p in enumerate(pts):
            cum[i + 1][j] = cum[i][j] + p[i]
    for i in range(5):
        top = ["%s,%s" % (num(xs[j]), num(yv(cum[i + 1][j]))) for j in range(len(pts))]
        bot = ["%s,%s" % (num(xs[j]), num(yv(cum[i][j]))) for j in reversed(range(len(pts)))]
        tip = "%s: %s" % (STATES[i], "; ".join("%s %d" % (r["date"], p[i]) for r, p in zip(hist, pts)))
        s.add('<path class="f%d" d="M%s L%s Z"><title>%s</title></path>' % (i, " L".join(top), " L".join(bot), escape(tip)))
        s.add('<polyline fill="none" stroke="var(--surface)" stroke-width="2" points="%s"/>' % " ".join(top))
    for x, d in zip(xs, dates):
        s.text(x, py1 + 20, d.isoformat(), "ink2", 11, "middle")
    # marker and direct label at the top of the partial band at the last point
    lx, ly = xs[-1], yv(pts[-1][0] + pts[-1][1])
    s.add('<circle cx="%s" cy="%s" r="4" class="f1" stroke="var(--surface)" stroke-width="2"><title>%s</title></circle>'
          % (num(lx), num(ly), escape("works in game or partly: %s %d" % (hist[-1]["date"], pts[-1][0] + pts[-1][1]))))
    s.text(lx + 12, ly + 4, "%d work in game or partly (%s)" % (pts[-1][0] + pts[-1][1], hist[-1]["date"]), "ink", 12)
    legend(s, 20, 316, 150)
    return s.render(350)


# ---------------------------------------------------------------- markdown

def md_row(cells):
    return "| " + " | ".join(str(c) for c in cells) + " |"


def build_doc(comments, acts, syss, hist):
    ac, sc = count_states(acts), count_states(syss)
    L = ["# Progress to 100%", "",
         "Generated by tools/progress/d1-progress.py from ps4/status/coverage.tsv; do not edit by hand.", "",
         "Every Destiny 1 activity has one row in the whole-game coverage register, and so does each game system. "
         "This page counts those rows by state. %s %s" % (summary_sentence(ac, "activities", True),
                                                          summary_sentence(sc, "systems", False)), "",
         "The tables under each image carry the same numbers as the image.", "",
         "## Overall", "",
         "![Stacked bars of activities and systems by state](progress/overall.svg)", "",
         md_row(["State", "Activities", "% of activities", "Systems", "% of systems"]), md_row(["---"] * 5)]
    for i, st in enumerate(STATES):
        L.append(md_row([st, ac[i], pct(ac[i], len(acts)), sc[i], pct(sc[i], len(syss))]))
    L.append(md_row(["total", len(acts), "100", len(syss), "100"]))
    L += ["", "## By kind", "", "![One stacked bar per activity kind](progress/by-kind.svg)", "",
          md_row(["Kind", "Activities"] + STATES), md_row(["---"] * 7)]
    for k, lab in KINDS:
        rows = [r for r in acts if r["kind"] == k]
        c = count_states(rows)
        L.append(md_row(["%s (`%s`)" % (lab, k), len(rows)] + ["%d (%s%%)" % (n, pct(n, len(rows))) for n in c]))
    L += ["", "## Block map", "",
          "![One square per activity, grouped by kind](progress/block-map.svg)", "",
          "Each square is one activity row, ordered by activity index inside its kind, so a square keeps its place "
          "when its state changes. Hover a square for its index, name and state. The per-kind table above has the "
          "counts.", "",
          "## Systems", "", "![One tile per system, coloured by state](progress/systems.svg)", "",
          md_row(["Group", "Systems"] + STATES), md_row(["---"] * 7)]
    for title, prefix in (("Game systems (`sys-*`)", "sys-"), ("Activity systems (`act-*`)", "act-")):
        rows = [r for r in syss if r["id"].startswith(prefix)]
        L.append(md_row([title, len(rows)] + count_states(rows)))
    L += ["", "## History", "", "![Stacked area of activities by state over time](progress/history.svg)", "",
          "One row per date, taken from ps4/status/progress-history.tsv. `A` columns count activities, `S` columns "
          "count systems.", "",
          md_row(["Date", "Source"] + ["A " + s for s in STATES] + ["S " + s for s in STATES]), md_row(["---"] * 12)]
    for r in hist:
        L.append(md_row([r["date"], r["source"]] + hist_counts(r)))
    L += ["", "## What the states mean", "",
          "The register's own header says:", ""]
    L += ["> " + c.lstrip("#").strip() for c in comments]
    L += ["", "## Where the evidence is", "",
          "- [docs/COVERAGE.md](COVERAGE.md) has the per-area coverage and section 21 on the register.",
          "- [ps4/status/coverage.tsv](../ps4/status/coverage.tsv) has one row per activity and system, with the "
          "evidence and next step for each.",
          "- [tools/progress/README.md](../tools/progress/README.md) says how this page is regenerated.", ""]
    return "\n".join(L)


# ---------------------------------------------------------------- driver

def generate():
    comments, acts, syss = load_register()
    hist = load_history()
    out = {
        DOC: build_doc(comments, acts, syss, hist),
        IMG / "overall.svg": chart_overall(acts, syss),
        IMG / "by-kind.svg": chart_by_kind(acts),
        IMG / "block-map.svg": chart_block_map(acts),
        IMG / "systems.svg": chart_systems(syss),
        IMG / "history.svg": chart_history(hist),
    }
    return {p: t.encode("utf8") for p, t in out.items()}


def record(day, source):
    comments, acts, syss = load_register()
    cur = counts_row(acts, syss)
    head, rows = read_tsv(HISTORY)
    if rows and hist_counts(rows[-1]) == cur:
        print("history: last row already matches the register; nothing recorded")
        return 0
    new = dict(zip(HISTORY_COLS, [day, source] + [str(c) for c in cur]))
    if rows and rows[-1]["date"] == day:
        rows[-1] = new
    else:
        rows.append(new)
    with open(HISTORY, "w", encoding="utf8", newline="") as f:
        f.write("".join(head))
        f.write("\t".join(HISTORY_COLS) + "\n")
        for r in rows:
            f.write("\t".join(r[c] for c in HISTORY_COLS) + "\n")
    print("history: recorded %s %s" % (day, cur))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="write nothing; exit 1 if any output is stale")
    ap.add_argument("--record", action="store_true", help="append the current counts to the history file")
    ap.add_argument("--date", help="history date, YYYY-MM-DD (default: today, UTC)")
    ap.add_argument("--source", default="local", help="history source label, such as '#510'")
    a = ap.parse_args(argv)
    if a.record:
        day = a.date or datetime.now(timezone.utc).date().isoformat()
        date.fromisoformat(day)
        return record(day, a.source)
    out = generate()
    stale = [p for p, data in out.items()
             if not p.exists() or p.read_bytes().replace(bytes([13, 10]), bytes([10])) != data]
    if a.check:
        for p in stale:
            print("stale: %s" % p.relative_to(ROOT).as_posix())
        if stale:
            print("run: python tools/progress/d1-progress.py")
        return 1 if stale else 0
    IMG.mkdir(parents=True, exist_ok=True)
    for p in stale:
        p.write_bytes(out[p])
        print("wrote %s" % p.relative_to(ROOT).as_posix())
    return 0


if __name__ == "__main__":
    sys.exit(main())
