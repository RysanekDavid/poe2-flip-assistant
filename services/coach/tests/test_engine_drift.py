"""Pin every value the engine tools mirror from TypeScript to its TypeScript source.

The engine tools read what the Node app persisted, but a few tables and constants cannot be read
from the database (recipe labels, the craft gate, FarmAdvisor's tables, freshness windows). Each
is mirrored in Python; these tests fail when either side changes alone.
"""

import json
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import get_args

import pytest
from langchain_core.utils.function_calling import convert_to_openai_tool
from pydantic import BaseModel

from src.config import APP_ROOT, Settings
from src.strategies import models as strategy_models
from src.tools import craft_gate, farm_tables, flips, get_tools, snipe
from src.tools.engine_common import age_minutes

_ENGINE_TOOLS = {"get_top_flips", "get_craft_margins", "get_snipe_report", "get_farm_advice"}


def _ts(relative: str) -> str:
    return (APP_ROOT / relative).read_text(encoding="utf-8")


def _const(source: str, name: str) -> str:
    match = re.search(rf"(?:export )?const {name} = ([^;]+);", source)
    assert match is not None, f"{name} not found"
    return match.group(1).strip()


def _recipe_block(source: str, key: str) -> str:
    start = source.index(f'    key: "{key}",')
    following = source.find("\n    key: ", start + 1)
    return source[start : following if following != -1 else len(source)]


def _purpose(source: str, key: str) -> str:
    """A recipe's `purpose` line inside its own object literal; unset means "sell"."""
    block = _recipe_block(source, key)
    match = re.search(r'^    purpose: "(sell|use)",$', block, re.MULTILINE)
    return match.group(1) if match else "sell"


def test_recipe_identity_matches_the_typescript_recipe_data() -> None:
    pattern = re.compile(
        r'^    key: "([^"]+)",\n    domain: "([^"]+)",\n(?:    (?!label:)[^\n]*\n)*?'
        r'    label: "([^"]+)",',
        re.MULTILINE,
    )
    found: dict[str, tuple[str, str, str]] = {}
    unknown: set[str] = set()
    # globbed: a new data file must not be left out of the mirror unnoticed
    names = sorted(path.name for path in (APP_ROOT / "src/core").glob("craftRecipeData*.ts"))
    assert len(names) >= 11
    for name in names:
        source = _ts(f"src/core/{name}")
        matches = pattern.findall(source)
        # Every recipe object must be parsed; a formatting change must not silently drop one.
        assert len(matches) == len(re.findall(r"^    key: ", source, re.MULTILINE))
        in_blocks = 0
        for key, domain, label in matches:
            found[key] = (label, domain, _purpose(source, key))
            if "countUnknown: true" in _recipe_block(source, key):
                unknown.add(key)
                in_blocks += _recipe_block(source, key).count("countUnknown: true")
        # a flag in a bill shared above the recipes would never reach the mirror
        assert source.count("countUnknown: true") == in_blocks, name

    assert {key for key, m in craft_gate.RECIPES.items() if m.cost_unknown} == unknown
    mirrored = {key: (m.label, m.domain, m.purpose) for key, m in craft_gate.RECIPES.items()}
    assert mirrored == found


def test_craft_gate_constants_match_craft_valuation() -> None:
    source = _ts("src/core/craftValuation.ts")
    for name in (
        "GATE_MIN_TOTAL",
        "GATE_MIN_SAMPLES",
        "GATE_FLAGGED_MIN_RESULT_TOTAL",
        "RETURN_FLAG_MULTIPLE",
    ):
        assert int(_const(source, name)) == getattr(craft_gate, name), name
    reports = _ts("src/core/craftReports.ts")
    assert "return 3 * config.craftMargin.intervalMin * SCANNED_RECIPES.length * 60_000;" in reports
    env = _ts("src/config/env.ts")
    default = re.search(r'num\("CRAFT_MARGIN_INTERVAL_MIN", (\d+)\)', env)
    assert default is not None
    field = Settings.model_fields["craft_margin_interval_min"]
    assert field.default == int(default.group(1))


def test_autosnipe_interval_default_matches_the_web_app() -> None:
    env = _ts("src/config/env.ts")
    default = re.search(r'num\("AUTOSNIPE_INTERVAL_MIN", (\d+)\)', env)
    assert default is not None
    field = Settings.model_fields["autosnipe_interval_min"]
    assert field.default == int(default.group(1))


def test_farm_tables_match_farm_advisor() -> None:
    source = _ts("src/core/farmAdvisor.ts")
    overrides_block = source.split("const SOURCE_OVERRIDES", 1)[1].split("};", 1)[0]
    overrides = dict(re.findall(r'^\s+"([a-z0-9-]+)": "(\w+)",', overrides_block, re.MULTILINE))
    # Every entry line must be parsed; a reformatted entry must not silently drop out.
    assert len(overrides) == len(re.findall(r'^\s+"[^"]+":', overrides_block, re.MULTILINE))
    assert overrides == farm_tables.SOURCE_OVERRIDES

    labels_block = source.split("const FARM_LABELS", 1)[1].split("};", 1)[0]
    labels = {
        key: (label, hint)
        for key, label, hint in re.findall(
            r'^\s+(\w+): \{ label: "([^"]+)", hint: "([^"]*)" \},', labels_block, re.MULTILINE
        )
    }
    assert len(labels) == len(re.findall(r"^\s+\w+: \{", labels_block, re.MULTILINE))
    assert labels == farm_tables.FARM_LABELS
    assert int(_const(source, "MIN_VOLUME")) == farm_tables.MIN_VOLUME
    assert 'wAvgChange7d >= 30 ? "HOT" : wAvgChange7d >= 10 ? "WARM" : "COLD"' in source
    assert "it.baseValue * Math.log10(it.volume + 10)" in source


def test_exchange_windows_and_gate_text_match_the_cx_model() -> None:
    markets = _ts("src/core/cx/cxItemMarkets.ts")
    assert _const(markets, "CX_MAX_AGE_MS") == "3 * 60 * 60 * 1000"
    assert flips._CX_MAX_AGE_SECONDS == 3 * 60 * 60
    outcomes = _ts("src/core/cx/cxOutcomes.ts")
    assert int(_const(outcomes, "PERSISTENCE_WINDOW_DAYS")) == flips._PERSISTENCE_WINDOW_DAYS
    persistence = _ts("src/core/cx/cxPersistence.ts")
    held = int(_const(persistence, "MIN_HELD_HOURS"))
    window = int(_const(persistence, "SHORT_WINDOW_HOURS"))
    assert f"at least {held} of the last {window} digest hours" in flips._GATE
    env = _ts("src/config/env.ts")
    assert re.search(r'num\("CX_LIQ_RISKY_DIV_H", 100\)', env), "gate text quotes 100 Div/h"


def test_published_detail_columns_match_the_node_migration() -> None:
    source = _ts("src/db/cxEdgeDetail.ts")
    columns = tuple(re.findall(r'^\s+\["(\w+)", "(?:INTEGER|REAL)"\]', source, re.MULTILINE))
    assert columns == flips._DETAIL_COLUMNS


def _ts_keys(source: str, opener: str) -> set[str]:
    """Property names of one TS object literal / interface, from `opener` to its closing brace."""
    assert opener in source, f"{opener!r} not found"
    body = source.split(opener, 1)[1]
    end = re.search(r"^\}", body, re.MULTILINE)
    assert end is not None
    return set(re.findall(r"^  (\w+)\??:", body[: end.start()], re.MULTILINE))


def _aliases(model: type[BaseModel]) -> set[str]:
    return {str(field.alias) for field in model.model_fields.values()}


@pytest.mark.parametrize(
    ("model", "path", "opener"),
    [
        (
            craft_gate.LegReport,
            "src/core/craftRecipes.ts",
            "export const LegReportSchema = z.object({",
        ),
        (
            craft_gate.MarginReport,
            "src/core/craftRecipes.ts",
            "export const RecipeMarginReportSchema = z.object({",
        ),
        (
            craft_gate.NearMiss,
            "src/core/craftRecipes.ts",
            "export const NearMissSchema = z.object({",
        ),
        (snipe.SnipeFinding, "src/core/autoSnipe.ts", "export interface SnipeFinding {"),
        (snipe.ScanReport, "src/core/autoSnipe.ts", "export interface ScanReport {"),
    ],
)
def test_stored_json_field_names_match_the_typescript_schemas(
    model: type[BaseModel], path: str, opener: str
) -> None:
    ts_keys = _ts_keys(_ts(path), opener)

    assert _aliases(model) <= ts_keys, _aliases(model) - ts_keys


def _zod_enum(source: str, field: str) -> tuple[str, ...]:
    match = re.search(rf"^  {field}: z\.enum\(\[([^\]]+)\]\)", source, re.MULTILINE)
    assert match is not None, f"{field} enum not found"
    return tuple(re.findall(r'"([^"]+)"', match.group(1)))


def test_stored_enums_match_the_typescript_schemas() -> None:
    source = _ts("src/core/craftRecipes.ts")
    assert _zod_enum(source, "valuation") == get_args(craft_gate.Valuation)
    assert _zod_enum(source, "confidence") == get_args(craft_gate.Confidence)
    status = craft_gate.MarginReport.model_fields["status"].annotation
    assert _zod_enum(source, "status") == get_args(status)
    method = craft_gate.LegReport.model_fields["method"].annotation
    assert _zod_enum(source, "method") == get_args(method)


def test_rank_key_matches_typescript_golden() -> None:
    """tests/fixtures/craft_rank_golden.json is also asserted by src/scripts/testCraftRank.ts."""
    golden = json.loads((Path(__file__).parent / "fixtures" / "craft_rank_golden.json").read_text())
    now = datetime.fromisoformat(golden["now"]).replace(tzinfo=UTC)
    keyed = []
    for case in golden["cases"]:
        verdict = craft_gate.verdict_of(case["gateOk"], case["evDiv"], case["status"] == "ok")
        age = age_minutes(case["scannedAt"], now)
        rank = craft_gate.rank_key(
            verdict, case["evDiv"], case["marginPct"], case["confidence"], age, case["key"]
        )
        keyed.append((rank, verdict, case["key"]))
    ordered = sorted(keyed)
    expected = golden["expected"]
    tiers = {"pick": "picks", "near_miss": "nearMisses", "unpriced": "unpriced"}
    for verdict, name in tiers.items():
        assert [key for _, v, key in ordered if v == verdict] == expected[name], name
    assert [key for *_, key in ordered] == (
        expected["picks"] + expected["nearMisses"] + expected["unpriced"]
    )


@pytest.mark.parametrize("name", sorted(_ENGINE_TOOLS))
def test_engine_tools_bind_strictly_without_exposing_the_league(
    name: str, item_catalog_manifest: Path
) -> None:
    settings = Settings(_env_file=None, configured_item_catalog_path=item_catalog_manifest)
    tool = next(tool for tool in get_tools(settings) if tool.name == name)

    provider_tool = convert_to_openai_tool(tool, strict=True)["function"]
    schema = provider_tool["parameters"]

    assert provider_tool["strict"] is True
    assert schema["additionalProperties"] is False
    assert "league" not in schema["properties"]
    assert set(schema["required"]) == set(schema["properties"])
    assert schema["properties"]["limit"]["type"] == "integer"
    assert "league" in tool.get_input_schema().model_fields


_STRATEGY_OBJECTS = {
    "entityRefSchema": strategy_models.EntityRef,
    "yieldSchema": strategy_models.StrategyYield,
    "masterNodeSchema": strategy_models.MasterNode,
    "atlasMasterSchema": strategy_models.AtlasMaster,
    "atlasPassiveSchema": strategy_models.AtlasPassive,
    "tabletModSchema": strategy_models.TabletMod,
    "tabletSchema": strategy_models.Tablet,
    "waystoneSchema": strategy_models.Waystone,
    "budgetSchema": strategy_models.Budget,
    "ratingSchema": strategy_models.Rating,
    "ratingsSchema": strategy_models.Ratings,
    "durabilitySchema": strategy_models.Durability,
    "patchStampSchema": strategy_models.PatchStamp,
    "measuredSchema": strategy_models.Measured,
    "farmStrategySchema": strategy_models.FarmStrategy,
    "rollTargetSchema": strategy_models.RollTarget,
    "rollStepSchema": strategy_models.RollStep,
    "demandSchema": strategy_models.Demand,
    "conversionLegSchema": strategy_models.ConversionLeg,
    "conversionSchema": strategy_models.Conversion,
    "tradeLegSchema": strategy_models.TradeLeg,
    "oddsSchema": strategy_models.Odds,
    "rollAndSellStrategySchema": strategy_models.RollAndSellStrategy,
    "tradeStrategySchema": strategy_models.TradeStrategy,
}


_STRATEGY_KIND_MODELS = (
    strategy_models.FarmStrategy,
    strategy_models.RollAndSellStrategy,
    strategy_models.TradeStrategy,
)


def _zod_object_keys(source: str, name: str) -> set[str]:
    match = re.search(rf"export const {name} = z\n  \.object\(\{{\n(.*?)\n  \}}\)", source, re.S)
    assert match is not None, f"{name} not found as `z\\n  .object({{`"
    return set(re.findall(r"^    (\w+):", match.group(1), re.MULTILINE))


@pytest.mark.parametrize("name", sorted(_STRATEGY_OBJECTS))
def test_strategy_models_match_the_zod_schema(name: str) -> None:
    keys = _zod_object_keys(_ts("src/core/strategies/schema.ts"), name)
    assert keys == set(_STRATEGY_OBJECTS[name].model_fields), name


def _ts_string_tuple(source: str, name: str) -> tuple[str, ...]:
    match = re.search(rf"export const {name} = \[([^\]]+)\] as const;", source)
    assert match is not None, f"{name} not found"
    return tuple(re.findall(r'"([^"]+)"', match.group(1)))


def test_strategy_enums_and_claim_rules_match_typescript() -> None:
    schema = _ts("src/core/strategies/schema.ts")
    assert _ts_string_tuple(schema, "MECHANICS") == get_args(strategy_models.Mechanic)
    assert _ts_string_tuple(schema, "BUDGET_TIERS") == strategy_models.BUDGET_ORDER
    assert _ts_string_tuple(schema, "MASTERS") == get_args(strategy_models.Master)
    assert _ts_string_tuple(schema, "MOD_SIDES") == get_args(strategy_models.ModSide)
    assert _ts_string_tuple(schema, "WAYSTONE_TOTALS") == get_args(strategy_models.WaystoneTotal)
    assert "/^explicit\\.stat_\\d+$/" in schema
    assert strategy_models.TRADE_STAT_ID_PATTERN == r"^explicit\.stat_\d+$"
    assert int(_const(schema, "RATING_MIN")) == strategy_models.RATING_MIN
    assert int(_const(schema, "RATING_MAX")) == strategy_models.RATING_MAX
    assert _ts_string_tuple(schema, "STRATEGY_KINDS") == get_args(strategy_models.StrategyKind)
    assert _ts_string_tuple(schema, "ITEM_RARITIES") == get_args(strategy_models.ItemRarity)
    assert _ts_string_tuple(schema, "SELL_UNITS") == get_args(strategy_models.SellUnit)
    version = int(_const(schema, "STRATEGY_SCHEMA_VERSION"))
    assert version == 3
    for model in _STRATEGY_KIND_MODELS:
        assert get_args(model.model_fields["schema_version"].annotation) == (version,), model
    kinds = tuple(get_args(m.model_fields["kind"].annotation)[0] for m in _STRATEGY_KIND_MODELS)
    assert kinds == get_args(strategy_models.StrategyKind)
    union = re.search(r'strategySchema = z\.discriminatedUnion\("kind", \[([^\]]+)\]\)', schema)
    assert union is not None
    assert [n.strip() for n in union.group(1).split(",")] == [
        "farmStrategySchema",
        "rollAndSellStrategySchema",
        "tradeStrategySchema",
    ]
    claim = _ts("src/lib/claim.ts")
    assert _ts_string_tuple(claim, "CLAIM_VERDICTS") == get_args(strategy_models.ClaimVerdict)
    rules = re.search(r"MIN_SOURCES: Record<ClaimVerdict, number> = \{([^}]+)\}", claim)
    assert rules is not None
    parsed = {k: int(v) for k, v in re.findall(r"(\w+): (\d+)", rules.group(1))}
    assert parsed == strategy_models.MIN_SOURCES
    assert _ts_string_tuple(claim, "RMT_DOMAINS") == strategy_models.RMT_DOMAINS
    assert set(strategy_models.Claim.model_fields) == {"v", "src", "note"}
