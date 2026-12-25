"""Collect builds from poe.ninja's public build pages, with their written permission.

python -m build_stats.ninja_pages --league conquerorsofwraeclast --ascendancy Deadeye

Pages load in a normal browser and the collector reads what the page itself receives. Any refusal,
challenge, server error or slow page ends the whole run; it never retries or works around one.
"""

import argparse
import re
import time
from pathlib import Path
from urllib.parse import quote, urlsplit

from playwright.sync_api import Error, Page, Response, Route, sync_playwright

from .pace import Pacer, single_run
from .store import Store, anonymous_build

SITE = "https://poe.ninja"
# The owner gave this identifier to poe.ninja: keep it the same.
IDENTIFIER = "build-stats-collector/1.0 (id=384823697c9f)"
SKIPPED_RESOURCES = frozenset({"image", "font", "media"})
SLOW_PAGE_MS = 15_000
CHARACTER_API = re.compile(r"/api/.*/character\?")
CHARACTER_LINK = 'a[href*="/character/"]'


class Refused(RuntimeError):
    """The site answered with something other than the page: stop, do not work around it."""


def should_load(url: str, resource: str) -> bool:
    """Only poe.ninja's own page code and data: no ads, analytics or artwork."""
    return urlsplit(url).hostname == "poe.ninja" and resource not in SKIPPED_RESOURCES


def _route(route: Route) -> None:
    if should_load(route.request.url, route.request.resource_type):
        route.continue_()
    else:
        route.abort()


def _require_ok(response: Response | None, what: str) -> Response:
    if response is None or response.status != 200:
        raise Refused(f"{what}: HTTP {response.status if response else 'no response'}")
    return response


def _character_links(page: Page, league: str, ascendancy: str) -> list[str]:
    url = f"{SITE}/poe2/builds/{league}?class={quote(ascendancy)}"
    _require_ok(page.goto(url, wait_until="domcontentloaded"), "class page")
    page.wait_for_selector(CHARACTER_LINK)
    hrefs = page.eval_on_selector_all(
        CHARACTER_LINK, "links => links.map(link => link.getAttribute('href'))"
    )
    return list(dict.fromkeys(hrefs))


def _load_build(page: Page, href: str) -> dict[str, object]:
    with page.expect_response(CHARACTER_API) as caught:
        _require_ok(page.goto(SITE + href, wait_until="domcontentloaded"), "character page")
    return anonymous_build(_require_ok(caught.value, "character data").json())


def _collect(page: Page, pacer: Pacer, store: Store, league: str, ascendancy: str) -> None:
    if store.fresh(time.time()):
        print(f"{ascendancy}: refreshed less than a week ago, skipped", flush=True)
        return
    store.start()
    pacer.wait_turn()
    pending = store.pending(_character_links(page, league, ascendancy))
    print(f"{ascendancy}: {len(pending)} builds to load", flush=True)
    for number, href in enumerate(pending, 1):
        pacer.wait_turn()
        store.add(href, _load_build(page, href))
        if number % 10 == 0:
            print(f"{ascendancy}: {number}/{len(pending)}", flush=True)
    store.finish()
    print(f"{ascendancy}: done", flush=True)


def _run(data_dir: Path, league: str, ascendancies: list[str]) -> None:
    pacer = Pacer(data_dir / "pace.json")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome")
        probe = browser.new_page()
        agent = probe.evaluate("navigator.userAgent")
        probe.close()
        context = browser.new_context(user_agent=f"{agent} {IDENTIFIER}")
        context.set_default_timeout(SLOW_PAGE_MS)
        context.route("**/*", _route)
        page = context.new_page()
        for ascendancy in ascendancies:
            folder = data_dir / league / re.sub(r"\W+", "-", ascendancy.lower())
            _collect(page, pacer, Store(folder), league, ascendancy)


def main() -> None:
    parser = argparse.ArgumentParser(prog="build_stats.ninja_pages", description=__doc__)
    parser.add_argument("--league", required=True, help="slug from the poe.ninja address")
    parser.add_argument("--ascendancy", required=True, nargs="+")
    parser.add_argument("--data-dir", type=Path, default=Path("collected"))
    args = parser.parse_args()
    args.data_dir.mkdir(parents=True, exist_ok=True)
    with single_run(args.data_dir / "running.lock"):
        try:
            _run(args.data_dir, args.league, args.ascendancy)
        except (Refused, Error) as error:
            # Playwright's message can quote the address, which holds a player name.
            reason = str(error) if isinstance(error, Refused) else type(error).__name__
            parser.exit(1, f"Stopped: {reason}. Saved builds are kept; do not rerun right away.\n")


if __name__ == "__main__":
    main()
