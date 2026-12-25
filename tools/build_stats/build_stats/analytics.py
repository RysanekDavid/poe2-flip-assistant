"""Aggregation, concentration (HHI) and CSV export."""

import csv
from collections import Counter, defaultdict
from collections.abc import Iterable, Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .privacy_and_schema import classify_item, clean_str

BUILD_LIST_KEYS = ("builds", "characters", "entries")
TOP_UNIQUES = 12


@dataclass
class Build:
    ascendancy: str
    items: list[Any]


@dataclass
class Stats:
    """Every counter counts builds, not items: two copies of a ring in one build count once."""

    total_builds: int = 0
    skipped_items: int = 0
    asc_counts: Counter[str] = field(default_factory=Counter)
    unique_counts: Counter[str] = field(default_factory=Counter)
    rare_base_counts: Counter[str] = field(default_factory=Counter)
    slot_filled: Counter[str] = field(default_factory=Counter)
    slot_items: defaultdict[str, Counter[str]] = field(default_factory=lambda: defaultdict(Counter))
    asc_uniques: defaultdict[str, Counter[str]] = field(
        default_factory=lambda: defaultdict(Counter)
    )

    @property
    def hhi(self) -> float:
        if not self.total_builds:
            return 0.0
        return sum((count / self.total_builds) ** 2 for count in self.asc_counts.values())

    @property
    def top3_share(self) -> float:
        return share_pct(sum(n for _, n in self.asc_counts.most_common(3)), self.total_builds)


def share_pct(count: int, total: int) -> float:
    return count / total * 100.0 if total else 0.0


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _columnar_builds(payload: dict[str, Any]) -> Iterator[Build]:
    names, item_rows = payload["classNames"], _as_list(payload.get("items"))
    for row, class_index in enumerate(payload["classes"]):
        known = isinstance(class_index, int) and 0 <= class_index < len(names)
        ascendancy = clean_str(names[class_index]) if known else None
        items = _as_list(item_rows[row]) if row < len(item_rows) else []
        yield Build(ascendancy or "Unknown", items)


def iter_builds(payload: dict[str, Any]) -> Iterator[Build]:
    if isinstance(payload.get("classes"), list) and isinstance(payload.get("classNames"), list):
        yield from _columnar_builds(payload)
        return
    key = next((k for k in BUILD_LIST_KEYS if isinstance(payload.get(k), list)), None)
    if key is None:
        raise ValueError(f"unrecognised payload, top-level keys: {sorted(payload)}")
    for build in payload[key]:
        if not isinstance(build, dict):
            raise ValueError(f"'{key}' must contain objects, got {type(build).__name__}")
        ascendancy = clean_str(build.get("ascendancy") or build.get("class")) or "Unknown"
        yield Build(ascendancy, _as_list(build.get("items")))


def _add_build(stats: Stats, build: Build) -> None:
    stats.total_builds += 1
    stats.asc_counts[build.ascendancy] += 1
    seen = set()
    for item in build.items:
        parsed = classify_item(item) if isinstance(item, dict) else None
        if parsed is None:
            stats.skipped_items += 1
        else:
            seen.add(parsed)

    uniques = {item.label for item in seen if item.bucket == "unique"}
    stats.unique_counts.update(uniques)
    stats.asc_uniques[build.ascendancy].update(uniques)
    stats.rare_base_counts.update({item.label for item in seen if item.bucket == "rare_base"})
    stats.slot_filled.update({item.slot for item in seen})
    for slot, label in {(item.slot, item.label) for item in seen}:
        stats.slot_items[slot][label] += 1


def compute_stats(payloads: Iterable[dict[str, Any]]) -> Stats:
    stats = Stats()
    for payload in payloads:
        for build in iter_builds(payload):
            _add_build(stats, build)
    return stats


def ranked(counter: Counter[str]) -> list[tuple[str, int]]:
    """Ties break by name, so the same input always gives the same files."""
    return sorted(counter.items(), key=lambda row: (-row[1], row[0]))


def _write_csv(path: Path, header: list[str], rows: Iterable[list[Any]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.writer(handle)
        writer.writerow(header)
        writer.writerows(rows)


def _write_ranked_csv(path: Path, column: str, counter: Counter[str], total: int) -> None:
    rows = ([label, n, f"{share_pct(n, total):.2f}"] for label, n in ranked(counter))
    _write_csv(path, [column, "builds_count", "share_pct"], rows)


def export_csvs(stats: Stats, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    total = stats.total_builds
    _write_ranked_csv(out_dir / "ascendancy_stats.csv", "ascendancy", stats.asc_counts, total)
    _write_ranked_csv(out_dir / "items_uniques.csv", "unique_item", stats.unique_counts, total)
    _write_ranked_csv(
        out_dir / "items_rare_bases.csv", "rare_base_type", stats.rare_base_counts, total
    )
    _write_csv(
        out_dir / "slot_coverage.csv",
        ["slot", "builds_with_item", "coverage_pct", "top_item", "top_item_count"],
        (
            [slot, n, f"{share_pct(n, total):.2f}", *ranked(stats.slot_items[slot])[0]]
            for slot, n in ranked(stats.slot_filled)
        ),
    )
    top = [label for label, _ in ranked(stats.unique_counts)[:TOP_UNIQUES]]
    _write_csv(
        out_dir / "ascendancy_x_uniques.csv",
        ["ascendancy", *top],
        ([asc, *(stats.asc_uniques[asc][u] for u in top)] for asc in sorted(stats.asc_counts)),
    )
    (out_dir / "summary_metrics.txt").write_text(
        f"total_builds={total}\n"
        f"ascendancy_hhi={stats.hhi:.4f}\n"
        f"ascendancy_top3_share_pct={stats.top3_share:.2f}\n"
        f"skipped_items={stats.skipped_items}\n",
        encoding="utf-8",
    )
