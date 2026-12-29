import type Database from "better-sqlite3";
import { RETIRED_ALERT_TYPES } from "../core/notify/prefs";

/** Alert types only the removed Hunt feature produced (its CRAFT_BASE / RESELL hunt modes). */
export const RETIRED_HUNT_ALERT_TYPES = ["CRAFT_BASE", "RESELL"] as const;

const HUNT_TABLES = ["hunt_hits", "hunts", "hunt_runtime"] as const;

function tableExists(conn: Database.Database, name: string): boolean {
  return conn.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) != null;
}

/**
 * The Hunt feature is gone (snipes arrive only as alerts now). Drop its tables and everything
 * that only made sense next to them, in one transaction. IRREVERSIBLE on an existing database:
 * saved hunts and their hit history are deleted — restore from a nightly backup if needed.
 *
 * Keyed on the `hunts` table itself, so it runs exactly once: a fresh database never has it, and
 * after the drop every later boot is a single sqlite_master lookup (web + poller boot together,
 * and an unconditional DELETE sweep would be a schema-time write racing the other process).
 * Runs after ensureNotifySchema, so notify_prefs exists.
 */
export function dropRetiredHunts(conn: Database.Database): boolean {
  if (!tableExists(conn, "hunts")) return false;
  const types = RETIRED_HUNT_ALERT_TYPES.map(() => "?").join(", ");
  conn.transaction(() => {
    for (const t of HUNT_TABLES) conn.exec(`DROP TABLE IF EXISTS ${t}`);
    conn.prepare("DELETE FROM scan_request WHERE kind = 'hunts'").run();
    conn.prepare("DELETE FROM subsystem_heartbeat WHERE name = 'hunts'").run();
    // Hunt-hit alerts point at listings and searches that no longer exist; their queued Discord
    // deliveries go with them (notify_queue.alert_id cascades).
    conn.prepare(`DELETE FROM alerts WHERE type IN (${types})`).run(...RETIRED_HUNT_ALERT_TYPES);
    conn.prepare(`DELETE FROM notify_prefs WHERE type IN (${types})`).run(...RETIRED_HUNT_ALERT_TYPES);
  })();
  console.warn("[db] removed the retired Hunt tables (hunts, hunt_hits, hunt_runtime) and their alerts");
  return true;
}

/**
 * farm_user_speed held each user's manual minutes-per-run / Div-per-run from the removed Farm Div/h
 * input; nothing has read or written it since. Deleted with the owner's approval — IRREVERSIBLE on
 * an existing database (restore from a nightly backup if needed). It had no own indexes or
 * triggers, and DROP TABLE takes any with it anyway.
 *
 * Keyed on the table like dropRetiredHunts, so after the drop each boot is one sqlite_master
 * lookup; IF EXISTS covers the web and poller booting together and both seeing the table.
 */
export function dropRetiredFarmSpeed(conn: Database.Database): boolean {
  if (!tableExists(conn, "farm_user_speed")) return false;
  conn.exec("DROP TABLE IF EXISTS farm_user_speed");
  console.warn("[db] removed the retired farm_user_speed table (manual Farm pace input)");
  return true;
}

/**
 * Deliveries still waiting for Discord that carry figures of a retired alert type: the alert's
 * own send, and a digest built before the retirement with a "Top <type>" list of its values. A
 * digest that only counts the type shows no figure and is still sent. The alerts themselves stay.
 * The SELECT keeps every later boot read-only.
 */
export function dropRetiredDeliveries(conn: Database.Database): number {
  const types = RETIRED_ALERT_TYPES.map(() => "?").join(", ");
  const where = `status = 'pending' AND (
    alert_id IN (SELECT id FROM alerts WHERE type IN (${types}))
    OR (kind = 'digest' AND EXISTS (
      SELECT 1 FROM json_each(payload_json, '$.embeds[0].fields') AS f WHERE json_extract(f.value, '$.name') IN (${types}))))`;
  const args = [...RETIRED_ALERT_TYPES, ...RETIRED_ALERT_TYPES.map((t) => `Top ${t}`)];
  if (conn.prepare(`SELECT 1 FROM notify_queue WHERE ${where} LIMIT 1`).get(...args) == null) return 0;
  const dropped = conn.prepare(`DELETE FROM notify_queue WHERE ${where}`).run(...args).changes;
  console.warn(`[db] dropped ${dropped} unsent Discord deliveries of a retired alert type`);
  return dropped;
}
