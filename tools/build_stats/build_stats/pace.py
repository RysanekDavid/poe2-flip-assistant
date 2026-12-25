"""Request pacing that survives restarts, so rerunning the collector can never speed it up."""

import json
import os
import time
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

# poe.ninja asked that their servers never feel the collection. These are constants, not options.
MIN_PAUSE_S = 60.0
MAX_PAGES_PER_DAY = 500
DAY_S = 86_400.0


def next_allowed_at(history: list[float], now: float) -> float:
    """Earliest time of the next page load, given the times of the earlier ones."""
    if not history:
        return now
    earliest = history[-1] + MIN_PAUSE_S
    if len(history) >= MAX_PAGES_PER_DAY:
        earliest = max(earliest, history[-MAX_PAGES_PER_DAY] + DAY_S)
    return max(now, earliest)


class Pacer:
    def __init__(self, path: Path) -> None:
        self._path = path

    def wait_turn(self) -> None:
        """Block until a page may be loaded, and record it before the request goes out."""
        history = self._load()
        delay = next_allowed_at(history, time.time()) - time.time()
        if delay > MIN_PAUSE_S:
            print(f"Daily limit reached, continuing in {delay / 3600:.1f} h", flush=True)
        if delay > 0:
            time.sleep(delay)
        now = time.time()
        recent = [at for at in history if at > now - DAY_S]
        self._path.write_text(json.dumps([*recent, now]), encoding="utf-8")

    def _load(self) -> list[float]:
        if not self._path.exists():
            return []
        return [float(at) for at in json.loads(self._path.read_text(encoding="utf-8"))]


@contextmanager
def single_run(lock: Path) -> Iterator[None]:
    """Two collectors at once would double the rate."""
    try:
        handle = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        raise SystemExit(
            f"{lock} exists: a collector is already running. If it crashed, delete that file."
        ) from None
    os.close(handle)
    try:
        yield
    finally:
        lock.unlink()
