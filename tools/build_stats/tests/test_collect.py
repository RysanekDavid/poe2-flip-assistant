import json

import pytest

from build_stats import pace
from build_stats.collector import load_local_payloads
from build_stats.ninja_pages import should_load
from build_stats.store import REFRESH_S, Store, anonymous_build

MODEL = {
    "account": "SecretAcc",
    "name": "SecretChar",
    "class": "Deadeye",
    "level": 98,
    "items": [
        {
            "itemData": {
                "inventoryId": "Amulet",
                "name": "Doom Beads",
                "baseType": "Gold Amulet",
                "rarity": "Rare",
                "ilvl": 82,
                "explicitMods": ["+3 to Level of all [Projectile] Skills"],
                "desecratedMods": [{"description": "+50 to [Spirit|Spirit]"}],
            }
        }
    ],
    "jewels": [{"itemData": {"name": "Gem", "baseType": "Emerald", "rarity": "Unique"}}],
}


def test_pause_between_pages_and_daily_limit():
    assert pace.next_allowed_at([], 100.0) == 100.0
    assert pace.next_allowed_at([100.0], 110.0) == 100.0 + pace.MIN_PAUSE_S
    assert pace.next_allowed_at([100.0], 900.0) == 900.0
    full_day = [i * 60.0 for i in range(pace.MAX_PAGES_PER_DAY)]
    assert pace.next_allowed_at(full_day, full_day[-1] + 60) == pace.DAY_S


def test_restart_does_not_reset_the_pause(tmp_path, monkeypatch):
    slept = []
    monkeypatch.setattr(pace.time, "time", lambda: 1000.0)
    monkeypatch.setattr(pace.time, "sleep", slept.append)
    pace.Pacer(tmp_path / "pace.json").wait_turn()
    pace.Pacer(tmp_path / "pace.json").wait_turn()
    assert slept == [pace.MIN_PAUSE_S]


def test_second_collector_is_refused(tmp_path):
    lock = tmp_path / "running.lock"
    with pace.single_run(lock), pytest.raises(SystemExit), pace.single_run(lock):
        pass
    assert not lock.exists()


def test_only_site_code_and_data_load():
    assert should_load("https://poe.ninja/poe2/builds", "document")
    assert not should_load("https://poe.ninja/art.png", "image")
    assert not should_load("https://ads.example/x.js", "script")
    assert not should_load("https://poe.ninja.example/x.js", "script")


def test_build_is_anonymous_and_keeps_mods():
    build = anonymous_build(MODEL)
    assert "Secret" not in json.dumps(build)
    amulet, jewel = build["items"]
    assert "name" not in amulet
    assert amulet["explicit"] == ["+3 to Level of all Projectile Skills"]
    assert amulet["desecrated"] == ["+50 to Spirit"]
    assert (jewel["slot"], jewel["name"]) == ("Jewel", "Gem")


def test_store_resumes_without_storing_names(tmp_path):
    store = Store(tmp_path)
    store.start()
    store.add("/character/SecretAcc/SecretChar", anonymous_build(MODEL))
    again = Store(tmp_path)
    again.start()
    assert again.pending(["/character/SecretAcc/SecretChar", "/character/B/C"]) == [
        "/character/B/C"
    ]
    assert all("Secret" not in path.read_text(encoding="utf-8") for path in tmp_path.iterdir())
    assert load_local_payloads(tmp_path / "builds.jsonl")[0]["builds"][0]["level"] == 98


def test_finished_refresh_waits_a_week_then_starts_over(tmp_path):
    store = Store(tmp_path)
    store.start()
    store.add("/a", anonymous_build(MODEL))
    store.finish()
    done = float((tmp_path / "done").read_text())
    assert store.fresh(done + REFRESH_S - 1)
    assert not store.fresh(done + REFRESH_S)
    assert not (tmp_path / "seen.txt").exists()
    store.start()
    assert not (tmp_path / "builds.jsonl").exists()
