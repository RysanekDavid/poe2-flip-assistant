"""Anonymised collection store: one JSON line per build, plus keyed hashes to resume from."""

import hashlib
import hmac
import json
import re
import secrets
import time
from pathlib import Path
from typing import Any

REFRESH_S = 7 * 86_400.0
MOD_KEYS = {
    "explicitMods": "explicit",
    "implicitMods": "implicit",
    "fracturedMods": "fractured",
    "desecratedMods": "desecrated",
    "craftedMods": "crafted",
    "runeMods": "rune",
    "enchantMods": "enchant",
}


def clean_mod(mod: Any) -> str:
    """Turn `[Resistances|Cold Resistance]` into `Cold Resistance`."""
    text = mod if isinstance(mod, str) else mod["description"]
    return re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", text)


def _item(raw: dict[str, Any]) -> dict[str, Any]:
    data = raw.get("itemData", raw)
    item = {
        "slot": data.get("inventoryId") or "Jewel",
        "baseType": data["baseType"],
        "rarity": data["rarity"],
        "ilvl": data.get("ilvl"),
        "corrupted": bool(data.get("corrupted")),
    }
    if data["rarity"] == "Unique":
        item["name"] = data["name"]
    for source, target in MOD_KEYS.items():
        item[target] = [clean_mod(mod) for mod in data.get(source) or []]
    return item


def anonymous_build(model: dict[str, Any]) -> dict[str, Any]:
    """Copy only the listed fields, so a new identity field upstream can never leak in."""
    items = [_item(raw) for key in ("items", "jewels") for raw in model.get(key) or []]
    return {"ascendancy": model["class"], "level": model["level"], "items": items}


class Store:
    """Files of one league and ascendancy."""

    def __init__(self, folder: Path) -> None:
        folder.mkdir(parents=True, exist_ok=True)
        self._builds = folder / "builds.jsonl"
        self._seen = folder / "seen.txt"
        self._key = folder / "key"
        self._done = folder / "done"

    def fresh(self, now: float) -> bool:
        return self._done.exists() and now - float(self._done.read_text()) < REFRESH_S

    def start(self) -> None:
        """Resume an unfinished refresh; after a finished one, begin again from nothing."""
        if self._done.exists():
            for path in (self._builds, self._seen, self._key, self._done):
                path.unlink(missing_ok=True)
        if not self._key.exists():
            self._key.write_text(secrets.token_hex(32))

    def _hash(self, href: str) -> str:
        key = bytes.fromhex(self._key.read_text())
        return hmac.new(key, href.encode(), hashlib.sha256).hexdigest()

    def pending(self, hrefs: list[str]) -> list[str]:
        seen = set(self._seen.read_text().split()) if self._seen.exists() else set()
        return [href for href in hrefs if self._hash(href) not in seen]

    def add(self, href: str, build: dict[str, Any]) -> None:
        with self._builds.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(build, ensure_ascii=False) + "\n")
        with self._seen.open("a", encoding="utf-8") as handle:
            handle.write(self._hash(href) + "\n")

    def finish(self) -> None:
        """The hashes only serve resuming, so they go with the key once the refresh is complete."""
        self._done.write_text(str(time.time()))
        self._seen.unlink(missing_ok=True)
        self._key.unlink(missing_ok=True)
