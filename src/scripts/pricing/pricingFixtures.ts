import type { PublicTrade } from "../../api/tradePublic";
import type { TradeQuery } from "../../lib/tradeLink";

/** Synthetic trade2 answers in the shape the live API sends (checked against captures of 2026-12-29). */
export const LEAGUE = "Pricing Test League";
export const OTHER_LEAGUE = "Pricing Old League";
export const RATES = { exaltPerDivine: 400, chaosPerDivine: 20 } as const;
export const NOW = Date.parse("2026-12-29T00:00:00Z");
export const HOUR = 3_600_000;

export interface FakeAsk {
  seller: string;
  amount: number;
  currency?: string;
  /** false = a whisper listing: no merchant fee. */
  instant?: boolean;
  mirrored?: boolean;
}

let serial = 0;

export function rawListing(a: FakeAsk): unknown {
  serial += 1;
  return {
    id: `listing${serial}`,
    listing: {
      indexed: "2026-12-28T20:00:00Z",
      stash: { name: "Secret Tab", x: 1, y: 2 },
      price: { type: "~price", amount: a.amount, currency: a.currency ?? "divine" },
      account: { name: a.seller, lastCharacterName: "SecretCharacter", online: null },
      whisper: `@${a.seller} Hi, I would like to buy your bow`,
      whisper_token: "secret-token",
      ...(a.instant === false ? {} : { fee: 5000 }),
    },
    item: {
      name: "Test Song",
      baseType: "Warmonger Bow",
      rarity: "Rare",
      ilvl: 82,
      ...(a.mirrored === true ? { duplicated: true } : {}),
      explicitMods: [{ description: "160% increased [Physical] Damage", hash: "stat.explicit.stat_1509134228" }],
      extended: { pdps: 450.5 },
    },
  };
}

/** `amounts` in Divine, one seller each. */
export const sellers = (...amounts: number[]): FakeAsk[] => amounts.map((amount, i) => ({ seller: `seller-${i}`, amount }));

export interface FakeTrade extends PublicTrade {
  searches: Array<{ league: string; query: TradeQuery }>;
  fetches: number;
}

/** A market whose every search finds `asks` (already cheapest first, like trade2). */
export function fakeTrade(asks: readonly FakeAsk[], total = asks.length): FakeTrade {
  const raw = new Map(asks.map((a) => rawListing(a)).map((r) => [(r as { id: string }).id, r]));
  const trade: FakeTrade = {
    searches: [],
    fetches: 0,
    async search(league, query) {
      trade.searches.push({ league, query });
      return { id: `search${trade.searches.length}`, ids: [...raw.keys()], total };
    },
    async fetchRaw(ids) {
      trade.fetches += 1;
      return ids.map((id) => raw.get(id) ?? null);
    },
  };
  return trade;
}
