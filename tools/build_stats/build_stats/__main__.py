"""CLI entry point: python -m build_stats --input-json builds.json"""

import argparse
from pathlib import Path

from .analytics import compute_stats, export_csvs
from .charts import export_charts
from .collector import load_local_payloads


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="build_stats", description="Anonymised PoE2 build and item statistics"
    )
    parser.add_argument("--input-json", type=Path, required=True)
    parser.add_argument("--out-dir", type=Path, default=Path("poe_stats_out"))
    args = parser.parse_args()

    stats = compute_stats(load_local_payloads(args.input_json))
    if not stats.total_builds:
        parser.exit(1, f"{args.input_json}: no builds found, nothing written\n")
    export_csvs(stats, args.out_dir)
    for key in export_charts(stats, args.out_dir):
        print(f"No data for chart: {key}")
    print(
        f"Done: {stats.total_builds} builds, HHI={stats.hhi:.4f}, Top3={stats.top3_share:.1f}%, "
        f"skipped items (not rare/unique or unknown rarity)={stats.skipped_items}"
    )


if __name__ == "__main__":
    main()
