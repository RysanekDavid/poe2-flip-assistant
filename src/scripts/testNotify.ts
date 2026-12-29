/* Discord notification contracts against a TEMP DB: webhook URL validation + masking, encryption
 * at rest (no plaintext token in the DB), per-type preference defaults, the alerts→queue trigger
 * honouring prefs for every writer, and Discord payload limits. No network.
 * Run: npm run test:notify (runWithTestEnv.ts notify sets DB_PATH + disables toasts). */
import { config } from "../config/env";
import { getDb } from "../db/database";
import { fireAlert } from "../core/alertEngine";
import { browserPrefs, getPrefs, readWebhook, setPref, setWebhook, tickerMutedTypes, setDigestEnabled, getDigestEnabled, digestData, dueRows, enqueueDigest } from "../db/notifyQueries";
import { getAlertCounts, getAlertFeed, markVisibleSeen } from "../db/alertQueries";
import { dropRetiredDeliveries } from "../db/retiredMigrations";
import { maskWebhook, redactWebhook, WebhookUrlSchema } from "../core/notify/webhookUrl";
import { alertBatchMessage, messageChars, type NotifyAlert } from "../core/notify/discordMessage";
import { defaultPrefs, NOTIFY_TYPES, resolvePrefs } from "../core/notify/prefs";
import type { NotifySettings } from "../lib/notifySettings";
import { deliverySummary } from "../lib/notifySummary";
import { ensureNotifySchema } from "../db/notifyMigrations";
import { sampleSnipeCard } from "./snipeCardFixture";

if (!/scratchpad|tmp|temp/.test(config.dbPath)) {
  console.error(`refusing to run against ${config.dbPath} — point DB_PATH at a temp file.`);
  process.exit(1);
}

let fail = 0;
const ok = (name: string, cond: boolean, extra = ""): void => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) fail++;
};

const TOKEN = "AbCdEf_ghIJkl-MNOPqrstuVWXyz0123456789abcdefGHIJKLmnopQRSTUVwxyz0123";
const URL = `https://discord.com/api/webhooks/123456789012345678/${TOKEN}`;

const db = getDb();
db.exec("DELETE FROM notify_queue; DELETE FROM notify_prefs; DELETE FROM notify_settings; DELETE FROM alerts;");
db.prepare("INSERT OR IGNORE INTO users (id, name, password_hash, api_key, role) VALUES (2, 'notify-member', 'x', 'pk_notify_2', 'member')").run();
db.prepare("UPDATE users SET discord_webhook_enc = NULL").run();
const queued = (userId: number): number =>
  (db.prepare("SELECT COUNT(*) c FROM notify_queue WHERE user_id = ?").get(userId) as { c: number }).c;

testTriggerIdempotent();
testUrlValidation();
testEncryption();
testPrefDefaults();
testEnqueue();
testMessageLimits();
testCardEmbed();
testDeliverySummary();
testRetiredType();

console.log(fail === 0 ? "\nALL PASS" : `\n${fail} FAILED`);
process.exit(fail === 0 ? 0 : 1);

function testTriggerIdempotent(): void {
  const version = (): number => db.pragma("schema_version", { simple: true }) as number;
  const before = version();
  ensureNotifySchema(db);
  ok("re-running the notify migration leaves the schema untouched", version() === before, `${before} → ${version()}`);
}

function testUrlValidation(): void {
  const valid = (u: string): boolean => WebhookUrlSchema.safeParse(u).success;
  ok("discord.com webhook accepted", valid(URL));
  ok("discordapp.com webhook accepted", valid(URL.replace("discord.com", "discordapp.com")));
  ok("canary.discord.com webhook accepted", valid(URL.replace("discord.com", "canary.discord.com")));
  ok("ptb.discord.com webhook accepted", valid(URL.replace("discord.com", "ptb.discord.com")));
  ok("mask keeps the real host", maskWebhook(URL.replace("discord.com", "ptb.discord.com")).startsWith("ptb.discord.com/api/webhooks/"));
  ok("surrounding whitespace trimmed", WebhookUrlSchema.safeParse(`  ${URL}\n`).data === URL);
  const bad = [
    URL.replace("https://", "http://"),
    URL.replace("discord.com", "discord.com.evil.io"),
    URL.replace("discord.com", "evil.io"),
    URL.replace("discord.com", "evil.discord.com"),
    URL.replace("discord.com", "canary.discordapp.com"),
    URL.replace("discord.com", "canarydiscord.com"),
    URL.replace("discord.com", "ptb.discord.com.evil.io"),
    URL.replace("https://discord.com", "https://ptb.discord.com@evil.io"),
    `${URL}/extra`,
    `${URL}?thread_id=1`,
    "https://discord.com/api/webhooks/123456789012345678",
    "https://discord.com/api/webhooks/abc/def",
    "not a url",
  ];
  ok("look-alikes / other hosts / extra paths rejected", bad.every((u) => !valid(u)), bad.filter(valid).join(", "));
  const issue = WebhookUrlSchema.safeParse(`${URL}x/y`).error?.issues[0]?.message ?? "";
  ok("validation error never echoes the token", issue.length > 0 && !issue.includes(TOKEN), issue);
  ok("mask keeps the id, hides the token", maskWebhook(URL).includes("123456789012345678") && !maskWebhook(URL).includes(TOKEN));
  ok("redact strips the token from free text", !redactWebhook(`POST ${URL} failed`).includes(TOKEN));
}

function testEncryption(): void {
  setWebhook(1, URL);
  const raw = (db.prepare("SELECT discord_webhook_enc AS enc FROM users WHERE id = 1").get() as { enc: string }).enc;
  ok("stored value is a secretbox token", raw.startsWith("v1.") && raw.split(".").length === 4);
  ok("no plaintext token or URL in the column", !raw.includes(TOKEN) && !raw.includes("discord.com"));
  const dump = JSON.stringify(db.prepare("SELECT * FROM users").all());
  ok("no plaintext token anywhere in users", !dump.includes(TOKEN));
  const back = readWebhook(1);
  ok("round-trip decrypts to the URL", back.state === "set" && back.url === URL);
  ok("user without a webhook reads none", readWebhook(2).state === "none");
  db.prepare("UPDATE users SET discord_webhook_enc = 'v1.bad.bad.bad' WHERE id = 2").run();
  ok("tampered token reads as unreadable, not as a URL", readWebhook(2).state === "unreadable");
  db.prepare("UPDATE users SET discord_webhook_enc = NULL WHERE id = 2").run();
}

function testPrefDefaults(): void {
  const prefs = getPrefs(2);
  const by = new Map(prefs.map((p) => [p.type, p]));
  ok("every notify type listed", prefs.length === NOTIFY_TYPES.length);
  ok("Discord ON by default: SNIPE, SPREAD", by.get("SNIPE")?.discord === true && by.get("SPREAD")?.discord === true);
  ok("Discord OFF by default: TREND, SPIKE", by.get("TREND")?.discord === false && by.get("SPIKE")?.discord === false);
  ok("ticker ON by default for every type", prefs.every((p) => p.ticker));
  ok("sound + popup ON by default for SNIPE only", by.get("SNIPE")?.sound === true && by.get("SNIPE")?.popup === true && prefs.filter((p) => p.type !== "SNIPE").every((p) => !p.sound && !p.popup));
  ok("unknown legacy type stays off Discord", defaultPrefs("VOLUME").discord === false);
  setPref(2, "SPIKE", { ticker: false });
  const spike = getPrefs(2).find((p) => p.type === "SPIKE");
  ok("changing one channel keeps the other's default", spike?.ticker === false && spike.discord === false);
  ok("muted ticker types reported", tickerMutedTypes(2).join(",") === "SPIKE");
  setPref(2, "SNIPE", { sound: false });
  const snipe = getPrefs(2).find((p) => p.type === "SNIPE");
  ok("sound off keeps popup/ticker/Discord", snipe?.sound === false && snipe.popup && snipe.ticker && snipe.discord);
  db.prepare("INSERT INTO notify_prefs (user_id, type, discord, ticker) VALUES (2, 'TREND', 1, 1)").run();
  const trend = getPrefs(2).find((p) => p.type === "TREND");
  ok("pre-column row (sound/popup NULL) falls back to the type's defaults", trend?.discord === true && trend.sound === false && trend.popup === false);
  const browser = browserPrefs(2);
  ok("browser prefs: chime/popup types", browser.soundTypes.length === 0 && browser.popupTypes.join(",") === "SNIPE" && browser.tickerMuted.join(",") === "SPIKE");
  ok("digest defaults on", getDigestEnabled(2));
  setDigestEnabled(2, false);
  ok("digest switch persists", !getDigestEnabled(2));
}

function testEnqueue(): void {
  const base = { itemName: "Doom Grip", message: "m", value: 40, threshold: 35 };
  fireAlert(2, "L", { ...base, type: "SNIPE", itemId: "u2-snipe" });
  ok("no webhook → nothing queued", queued(2) === 0);

  fireAlert(1, "L", { ...base, type: "SNIPE", itemId: "u1-snipe" });
  ok("SNIPE (default on) queued", queued(1) === 1);
  fireAlert(1, "L", { ...base, type: "TREND", itemId: "u1-trend" });
  ok("TREND (default off) not queued", queued(1) === 1);
  setPref(1, "TREND", { discord: true });
  fireAlert(1, "L", { ...base, type: "TREND", itemId: "u1-trend-2" });
  ok("TREND after opting in → queued", queued(1) === 2);
  setPref(1, "SNIPE", { discord: false });
  fireAlert(1, "L", { ...base, type: "SNIPE", itemId: "u1-snipe-2" });
  ok("SNIPE after opting out → not queued", queued(1) === 2);
  // league news is written by a raw INSERT on its own connection path — the trigger still sees it
  db.prepare("INSERT INTO alerts (user_id, league, type, item_id, item_name, message) VALUES (?, 'L', 'LEAGUE', 'league', 'L', 'new league')").run(1);
  ok("raw INSERT (league news) queued too", queued(1) === 3);
  const row = db.prepare("SELECT kind, status, attempts, alert_id FROM notify_queue ORDER BY id DESC LIMIT 1").get() as {
    kind: string; status: string; attempts: number; alert_id: number;
  };
  ok("queue row: pending alert delivery linked to its alert", row.kind === "alert" && row.status === "pending" && row.attempts === 0 && row.alert_id > 0);
  setWebhook(1, null);
  ok("clearing the webhook drops undelivered rows", queued(1) === 0);
  setPref(1, "SNIPE", { discord: true });
  setPref(1, "TREND", { discord: false });
}

function testMessageLimits(): void {
  const huge = (i: number): NotifyAlert => ({
    id: i, type: "SNIPE", item_id: `x${i}`, item_name: "N".repeat(400), message: "M".repeat(3000), value: 42.123, threshold: 35,
    whisper: `@seller Hi, I'd like to buy ${"W".repeat(1200)}`, link: `https://www.pathofexile.com/trade2/search/poe2/L/${"q".repeat(700)}`,
    details: null, league: "Runes of Aldur", created_at: "2026-09-26 10:00:00",
  });
  const msg = alertBatchMessage(Array.from({ length: 10 }, (_, i) => huge(i)));
  ok("10 alerts → one message with 10 embeds", msg.embeds.length === 10);
  ok("batch fits Discord's 6000-char budget", messageChars(msg) <= 6000, String(messageChars(msg)));
  ok("mentions disabled (listing text cannot ping @everyone)", msg.allowed_mentions.parse.length === 0);
  ok("titles within 256", msg.embeds.every((e) => e.title.length <= 256));
  ok("fields within 1024", msg.embeds.every((e) => e.fields.every((f) => f.value.length <= 1024)));
  const one = alertBatchMessage([{ ...huge(1), item_name: "Doom Grip", message: "40% under", whisper: "@x hi", link: "https://www.pathofexile.com/trade2/search/poe2/L/abc" }]);
  const fields = one.embeds[0]?.fields.map((f) => f.name).join(",") ?? "";
  ok("single alert keeps Value, League, Whisper and Trade fields", fields === "Value,League,Whisper,Trade", fields);
  ok("title links to the trade search", one.embeds[0]?.url === "https://www.pathofexile.com/trade2/search/poe2/L/abc");
  ok("value vs threshold rendered", one.embeds[0]?.fields[0]?.value === "42.1 vs threshold 35.0");
  ok("summary line for phone pushes", one.content === "1 new alert: SNIPE ×1", one.content);
  ok("webhook posts under the app name", one.username === "PoE2 Coach", one.username);
  let threw = false;
  try {
    alertBatchMessage([]);
  } catch {
    threw = true;
  }
  ok("empty batch refused loudly", threw);
}

function testCardEmbed(): void {
  const card = sampleSnipeCard();
  const a: NotifyAlert = {
    id: 7, type: "SNIPE", item_id: "listing-7", item_name: "Doom Grip", message: "75% under — 90 ex vs ~1.8 div (7 comps)",
    value: 75, threshold: 35, whisper: card.whisper, link: card.tradeUrl, details: JSON.stringify(card),
    league: "Runes of Aldur", created_at: "2026-09-26 10:00:00",
  };
  const embed = alertBatchMessage([a]).embeds[0];
  ok("SNIPE card → item art as the embed thumbnail", embed?.thumbnail?.url === card.icon);
  ok("SNIPE card → title links to the item's own trade search", embed?.url === card.tradeUrl);
  const names = embed?.fields.map((f) => f.name).join(",") ?? "";
  ok("SNIPE card → Ask, Value, Item fields replace the bare value", names === "Ask,Value,Item,League,Whisper,Trade", names);
  ok("title carries the base type", embed?.title === "SNIPE · Doom Grip (Vaal Gauntlets)", embed?.title);
  const broken = alertBatchMessage([{ ...a, details: "{\"v\":2}" }]).embeds[0];
  ok("unreadable card → plain text embed, no thumbnail", broken?.thumbnail === undefined && broken?.fields[0]?.name === "Value");
}

/** The one-line delivery status the Alerts disclosure and the Settings card both render. */
/** Stored alerts and saved preferences of a removed type stay in the DB and surface nowhere. */
function testRetiredType(): void {
  db.exec("DELETE FROM notify_queue; DELETE FROM alerts; DELETE FROM notify_prefs;");
  db.prepare("INSERT INTO notify_prefs (user_id, type, ticker, discord) VALUES (1, 'CRAFT_MARGIN', 1, 1)").run();
  const id = db
    .prepare("INSERT INTO alerts (user_id, league, type, item_id, item_name, message, value) VALUES (1, 'L', 'CRAFT_MARGIN', 'r', 'Boots', 'EV 45 div', 90)")
    .run().lastInsertRowid;
  db.prepare("DELETE FROM notify_queue").run();
  db.prepare("INSERT INTO notify_queue (user_id, kind, alert_id) VALUES (1, 'alert', ?)").run(id);

  ok("retired type: saved preference is ignored, settings still load", getPrefs(1).length === NOTIFY_TYPES.length);
  ok("retired type: not in the feed or the counts", getAlertFeed(1, "L").length === 0 && getAlertCounts(1, "L").length === 0);
  ok("retired type: mark-all-seen leaves the stored row alone", markVisibleSeen(1, "L", null) === 0);
  const digest = digestData(1, 0, Date.now() + 60_000, ["SNIPE", "SPREAD"]);
  ok("retired type: not in the Discord digest", digest.counts.length === 0 && digest.top.length === 0);
  const digestOf = (...names: string[]): string => JSON.stringify({ embeds: [{ fields: names.map((name) => ({ name, value: "• Boots — 90" })) }] });
  enqueueDigest(1, digestOf("Top SNIPE", "Top CRAFT_MARGIN"), db);
  enqueueDigest(1, digestOf("Top SNIPE"), db);
  ok("retired type: its unsent delivery and the digest listing its values are dropped once", dropRetiredDeliveries(db) === 2 && dropRetiredDeliveries(db) === 0);
  const left = db.prepare("SELECT payload_json AS p FROM notify_queue").all() as Array<{ p: string }>;
  ok("retired type: a digest without its values is still sent", left.length === 1 && left[0]!.p === digestOf("Top SNIPE"));
  ok("retired type: the stored alert itself stays", (db.prepare("SELECT COUNT(*) c FROM alerts").get() as { c: number }).c === 1);
}

function testDeliverySummary(): void {
  const prefs = resolvePrefs([]);
  const base: NotifySettings = {
    webhook: { state: "none", masked: null },
    prefs,
    digest: true,
    board: { enabled: false, posted: false, updatedAt: null, intervalMin: 60 },
    status: { pending: 0, lastSentAt: null, failed7d: 0, lastError: null, lastErrorAt: null },
  };
  const fresh = deliverySummary("default", base);
  ok("nothing set up → not configured, no digest claimed without a webhook", !fresh.configured && fresh.text === "Popups not enabled · Discord off", fresh.text);
  const discordTypes = prefs.filter((p) => p.discord).length;
  const unit = discordTypes === 1 ? "type" : "types";
  const hooked = deliverySummary("denied", { ...base, webhook: { state: "set", masked: "discord.com/…" } });
  ok("webhook set → configured, Discord types counted, digest shown", hooked.configured && hooked.text === `Popups blocked by the browser · Discord on for ${discordTypes} ${unit} · digest daily`, hooked.text);
  const popups = deliverySummary("granted", { ...base, prefs: prefs.map((p) => ({ ...p, popup: p.type === "SNIPE" })) });
  ok("popups granted → configured, one routed type", popups.configured && popups.text.startsWith("Popups on for 1 type ·"), popups.text);
  const lost = deliverySummary("unsupported", { ...base, webhook: { state: "unreadable", masked: null } });
  ok("an unreadable webhook is called out, not reported as off", !lost.configured && lost.text.includes("unreadable"), lost.text);
}
