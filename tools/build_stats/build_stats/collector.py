"""Local JSON input. Nothing here touches the network."""

import json
from pathlib import Path
from typing import Any

from .privacy_and_schema import sanitize_payload


def load_local_payloads(path: Path) -> list[dict[str, Any]]:
    """A JSON file in either supported shape, or the collector's .jsonl with one build per line."""
    text = path.read_text(encoding="utf-8")
    if path.suffix == ".jsonl":
        raw: Any = {"builds": [json.loads(line) for line in text.splitlines()]}
    else:
        raw = json.loads(text)
    sanitized = sanitize_payload(raw)
    payloads = sanitized if isinstance(sanitized, list) else [sanitized]
    if not all(isinstance(payload, dict) for payload in payloads):
        raise ValueError(f"{path}: expected a JSON object or a list of objects")
    return payloads
