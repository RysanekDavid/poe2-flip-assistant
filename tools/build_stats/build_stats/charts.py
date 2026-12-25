"""Presentation charts, one PNG per language."""

from collections import Counter
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from .analytics import Stats, ranked, share_pct

BAR, INK, MUTED = "#257de0", "#191919", "#666666"
TITLES = {
    "ascendancy": {"cs": "Nejhranější ascendancy", "en": "Top ascendancies"},
    "uniques": {"cs": "Nejpoužívanější unikátní itemy", "en": "Top unique items"},
    "rare_bases": {"cs": "Nejpoužívanější rare báze", "en": "Top rare base types"},
}
AXIS = {"cs": "Počet buildů (celkem {n})", "en": "Number of builds ({n} total)"}


def plot_hbar(
    counter: Counter[str], total: int, title: str, axis: str, out_file: Path, top_n: int = 10
) -> None:
    rows = ranked(counter)[:top_n][::-1]
    fig, ax = plt.subplots(figsize=(10, 5.2))
    bars = ax.barh([label for label, _ in rows], [n for _, n in rows], color=BAR, height=0.6)
    ax.bar_label(
        bars, [f"{n} ({share_pct(n, total):.0f} %)" for _, n in rows], padding=5, color=INK
    )
    ax.set_title(title, loc="left", color=INK, fontsize=15, pad=14)
    ax.set_xlabel(axis, color=MUTED)
    ax.margins(x=0.12)
    ax.xaxis.get_major_locator().set_params(integer=True)
    ax.tick_params(length=0, colors=MUTED)
    ax.tick_params(axis="y", labelcolor=INK)
    ax.spines[:].set_visible(False)
    fig.tight_layout()
    fig.savefig(out_file, dpi=180)
    plt.close(fig)


def export_charts(stats: Stats, out_dir: Path) -> list[str]:
    """Write the charts and return the names of those left out for lack of data."""
    counters = {
        "ascendancy": stats.asc_counts,
        "uniques": stats.unique_counts,
        "rare_bases": stats.rare_base_counts,
    }
    for key, counter in counters.items():
        for lang, title in TITLES[key].items():
            if counter:
                axis = AXIS[lang].format(n=stats.total_builds)
                out_file = out_dir / f"fig_{key}.{lang}.png"
                plot_hbar(counter, stats.total_builds, title, axis, out_file)
    return [key for key, counter in counters.items() if not counter]
