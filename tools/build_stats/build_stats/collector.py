"""Local JSON input. Nothing here touches the network."""

import json
from pathlib import Path
from typing import Any

from .privacy_and_schema import sanitize_payload


def load_local_payloads(path: Path) -> list[dict[str, Any]]:
    sanitized = sanitize_payload(json.loads(path.read_text(encoding="utf-8")))
    payloads = sanitized if isinstance(sanitized, list) else [sanitized]
    if not all(isinstance(payload, dict) for payload in payloads):
        raise ValueError(f"{path}: expected a JSON object or a list of objects")
    return payloads
