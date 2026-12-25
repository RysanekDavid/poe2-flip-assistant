# Build statistics for presentations

Offline tool: takes a local JSON file with builds, removes player identity, and writes CSVs and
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

There is no live collector. poe.ninja's builds API is internal and not for third-party use
(`docs/research/poe2-primary-data-sources.md`); the previous scraper was removed for that reason.
