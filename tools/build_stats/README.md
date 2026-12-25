# Build statistics for presentations

Takes a local JSON file with builds, removes player identity, and writes CSVs and
charts (Czech and English). It is not part of the web app, the Coach or the deploy.

```bash
cd tools/build_stats
uv run python -m build_stats --input-json builds.json --out-dir poe_stats_out
uv run pytest && uv run ruff check .
```

Input is an object, or a list of objects, in one of two shapes:

- `{"builds": [{"ascendancy": "Lich", "items": [{"name", "baseType", "rarity", "slot"}]}]}`
  (`characters` or `entries` also work as the list key)
- columnar: `{"classes": [0], "classNames": ["Lich"], "items": [[…]]}`

Rarity comes from `rarity` or GGG's `frameType`. Items that are not rare or unique, or whose rarity
is unknown, are counted in `skipped_items`. All counts are builds, not item copies.

## Collecting builds from poe.ninja

**Do not run this now.** poe.ninja's bot protection refuses it (HTTP 403, 2026-12-25), they give no
exceptions, and it must not be bypassed. They offered to consider an anonymous export instead.

poe.ninja gave the owner written permission (2026-12-25) to collect their public build pages for
anonymised statistics. They asked that their servers never feel it, so the limits are constants:

- one page at a time, 60 s apart, at most 500 a day, also across restarts,
- each ascendancy at most once a week,
- no images, ads or analytics,
- any refusal, challenge, error or slow page stops the run.

```bash
uv run --group collect python -m build_stats.ninja_pages --league conquerorsofwraeclast --ascendancy Deadeye Titan
uv run python -m build_stats --input-json collected/conquerorsofwraeclast/deadeye/builds.jsonl
```

It uses the installed Google Chrome. 100 builds take about 1 h 45 min; after an interruption the same
command continues where it stopped. `collected/` stays out of git and holds no player or account names.
The site lists the 100 highest-level characters of an ascendancy, so call the result "top 100 by level".
