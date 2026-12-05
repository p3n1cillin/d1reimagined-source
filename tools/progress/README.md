# Progress charts

`d1-progress.py` turns the whole-game coverage register (`ps4/status/coverage.tsv`) and its count history
(`ps4/status/progress-history.tsv`) into [docs/PROGRESS.md](../../docs/PROGRESS.md) and five SVGs in
`docs/progress/`:

| File | Shows |
|---|---|
| `overall.svg` | Activities and systems as two stacked bars, by state |
| `by-kind.svg` | One stacked bar per activity kind |
| `block-map.svg` | One square per activity row, grouped by kind, ordered by activity index |
| `systems.svg` | One tile per system row |
| `history.svg` | Activities by state over the history rows |

Python standard library only. The output is byte-deterministic (no clock), so a test can compare it with the
committed files.

```sh
python tools/progress/d1-progress.py            # regenerate every output
python tools/progress/d1-progress.py --check    # write nothing; exit 1 and list stale files
python tools/progress/d1-progress.py --record --source '#PR' [--date YYYY-MM-DD]
```

`--record` appends a history row when the register's counts differ from the last row. If the last row has the
same date it is replaced.

## Workflow

After editing `ps4/status/coverage.tsv`:

1. `python tools/progress/d1-progress.py --record --source '#PR'`
2. `python tools/progress/d1-progress.py`
3. Commit the register, `progress-history.tsv`, `docs/PROGRESS.md` and `docs/progress/` together.

`tests/test_progress_charts.py` fails when the outputs or the last history row drift from the register.
