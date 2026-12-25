"""Hard anonymisation and item normalisation."""

import re
from typing import Any, Literal, NamedTuple

FORBIDDEN_KEYS = frozenset(
    {
        "account",
        "accounts",
        "accountname",
        "accountnames",
        "character",
        "charactername",
        "charname",
        "name",
        "names",
        "username",
        "profile",
        "twitch",
        "ladder",
        "leagueid",
    }
)
# A character can also carry an icon or a slot, so only keys that exist on items alone may
# exempt "name" from removal. Weaker hints would let character names through.
ITEM_KEYS = frozenset({"basetype", "typeline", "rarity", "frametype"})
FRAME_RARITIES = {0: "normal", 1: "magic", 2: "rare", 3: "unique"}


class ClassifiedItem(NamedTuple):
    bucket: Literal["unique", "rare_base"]
    label: str
    slot: str


def looks_like_item(record: dict[str, Any]) -> bool:
    return any(str(key).lower() in ITEM_KEYS for key in record)


def sanitize_payload(obj: Any) -> Any:
    if isinstance(obj, dict):
        is_item = looks_like_item(obj)
        return {
            key: sanitize_payload(value)
            for key, value in obj.items()
            if str(key).lower() not in FORBIDDEN_KEYS or (is_item and str(key).lower() == "name")
        }
    if isinstance(obj, list):
        return [sanitize_payload(entry) for entry in obj]
    return obj


def clean_str(value: Any) -> str | None:
    if not value:
        return None
    return re.sub(r"\s+", " ", str(value)).strip() or None


def item_rarity(item: dict[str, Any]) -> str | None:
    rarity = clean_str(item.get("rarity"))
    if rarity:
        return rarity.lower()
    frame = item.get("frameType")
    return FRAME_RARITIES.get(frame) if isinstance(frame, int) else None


def classify_item(item: dict[str, Any]) -> ClassifiedItem | None:
    """Return None unless the item is a known unique or rare.

    Rarity is never guessed from the name: rares have random names too, so a guess would
    list them as uniques. The caller counts what was skipped.
    """
    slot = clean_str(item.get("slot") or item.get("inventoryId")) or "UnknownSlot"
    name = clean_str(item.get("name"))
    base = clean_str(item.get("baseType") or item.get("typeLine"))
    rarity = item_rarity(item)
    if rarity == "unique" and (label := name or base):
        return ClassifiedItem("unique", label, slot)
    if rarity == "rare" and base:
        return ClassifiedItem("rare_base", base, slot)
    return None
