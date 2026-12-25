import csv
import json
import sys

import pytest

from build_stats.__main__ import main
from build_stats.analytics import compute_stats
from build_stats.privacy_and_schema import classify_item, sanitize_payload

RING = {"name": "Test Unique", "baseType": "Ring", "rarity": "Unique", "slot": "Ring"}
BOOTS = {"name": "Doom Trail", "baseType": "Boots", "rarity": "Rare", "slot": "Boots"}
PAYLOAD = {
    "builds": [
        {"name": "SecretChar", "account": "SecretAcc", "ascendancy": "Lich", "items": [RING, RING]},
        {"name": "SecretTwo", "ascendancy": "Lich", "items": [RING, BOOTS]},
        {"name": "SecretThree", "icon": "x.png", "ascendancy": "Titan", "items": [BOOTS]},
    ]
}


def test_sanitize_removes_identity_but_keeps_item_names():
    text = json.dumps(sanitize_payload(PAYLOAD))
    assert "Secret" not in text
    assert "Test Unique" in text


def test_counts_builds_not_item_copies():
    stats = compute_stats([PAYLOAD])
    assert stats.total_builds == 3
    assert stats.unique_counts == {"Test Unique": 2}
    assert stats.asc_uniques["Lich"] == {"Test Unique": 2}
    assert stats.slot_items["Ring"] == {"Test Unique": 2}
    assert stats.rare_base_counts == {"Boots": 2}
    assert stats.hhi == pytest.approx(5 / 9)


def test_columnar_payload():
    payload = {"classes": [0, 9], "classNames": ["Lich"], "items": [[RING]]}
    assert compute_stats([payload]).asc_counts == {"Lich": 1, "Unknown": 1}


def test_rarity_is_not_guessed():
    assert classify_item({"name": "Doom Trail", "baseType": "Boots"}) is None
    assert classify_item({"name": "Doom Trail", "typeLine": "Boots", "frameType": 2}) == (
        "rare_base",
        "Boots",
        "UnknownSlot",
    )
    assert compute_stats([{"builds": [{"items": [{"name": "X"}]}]}]).skipped_items == 1


def test_unknown_payload_fails():
    with pytest.raises(ValueError, match="unrecognised payload"):
        compute_stats([{"error": "nope"}])


def test_cli_writes_outputs_without_identity(tmp_path, monkeypatch):
    source, out = tmp_path / "in.json", tmp_path / "out"
    source.write_text(json.dumps(PAYLOAD), encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["x", "--input-json", str(source), "--out-dir", str(out)])
    main()
    assert len(list(out.glob("fig_*.png"))) == 6
    text_files = [*out.glob("*.csv"), *out.glob("*.txt")]
    assert len(text_files) == 6
    assert all("Secret" not in path.read_text(encoding="utf-8") for path in text_files)
    with (out / "slot_coverage.csv").open(encoding="utf-8") as handle:
        assert next(csv.DictReader(handle))["top_item_count"] == "2"


def test_cli_fails_on_empty_input(tmp_path, monkeypatch):
    source = tmp_path / "in.json"
    source.write_text('{"builds": []}', encoding="utf-8")
    monkeypatch.setattr(sys, "argv", ["x", "--input-json", str(source)])
    with pytest.raises(SystemExit) as error:
        main()
    assert error.value.code == 1
