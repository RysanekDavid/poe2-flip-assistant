import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { PlanDocumentSchema, type PlanDocument } from "../engine/planDocument";

/**
 * Reads the plan documents from their folder. A file that is not a whole, consistent plan is reported
 * by name and left out: the page must never fill a gap with a number of its own.
 */

/** A plan is 2.5 to 5.1 MB as text; a file over this, packed or unpacked, is not read. */
export const MAX_PLAN_BYTES = 8 * 1024 * 1024;
/** Every file is parsed for every user, so a folder that only grows is cut to its newest. */
export const MAX_PLAN_FILES = 20;

/** What a user is told. The detail can name server paths, so it goes to the log only. */
export const BROKEN_REASON = { unreadable: "could not be read", tooLarge: "is too large", invalid: "is not a valid plan", overLimit: "are older than the newest plans kept" } as const;

export interface BrokenPlan {
  file: string;
  reason: string;
}

export interface PlanFolder {
  state: "not-configured" | "no-folder" | "ready";
  /** Newest first. */
  plans: PlanDocument[];
  /** The file of each plan, in the same order. */
  files: string[];
  broken: BrokenPlan[];
}

/** References the schema cannot check: the page follows them. */
function danglingReference(doc: PlanDocument): string | null {
  if (!doc.plan) return null;
  if (!doc.starts.some((s) => s.id === doc.plan?.startId)) return `the plan starts from "${doc.plan.startId}", which is not among the starts`;
  const ids = new Set(doc.plan.steps.map((s) => s.id));
  if (ids.size !== doc.plan.steps.length) return "two steps share an id";
  const lost = doc.plan.steps.flatMap((s) => s.outcomes).find((o) => o.next.stepId !== null && !ids.has(o.next.stepId));
  return lost ? `a result leads to "${lost.next.stepId}", which is not a step` : null;
}

const PACKED = /\.json\.gz$/i;
const PLAN_FILE = /\.json(\.gz)?$/i;

class Unshown extends Error {
  constructor(
    readonly shown: string,
    detail: string,
  ) {
    super(detail);
  }
}

function readPlan(path: string, size: number): PlanDocument {
  if (size > MAX_PLAN_BYTES) throw new Unshown(BROKEN_REASON.tooLarge, `the file is ${size} bytes, over the ${MAX_PLAN_BYTES} limit`);
  const bytes = readFileSync(path);
  let json: unknown;
  try {
    const raw = PACKED.test(path) ? gunzipSync(bytes, { maxOutputLength: MAX_PLAN_BYTES }) : bytes;
    json = JSON.parse(raw.toString("utf8")) as unknown;
  } catch (e: unknown) {
    throw new Unshown(BROKEN_REASON.invalid, e instanceof Error ? e.message : String(e));
  }
  const parsed = PlanDocumentSchema.safeParse(json);
  if (!parsed.success) {
    const where = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "document"}: ${i.message}`);
    throw new Unshown(BROKEN_REASON.invalid, `not a version 1 plan (${where.join("; ")})`);
  }
  const lost = danglingReference(parsed.data);
  if (lost) throw new Unshown(BROKEN_REASON.invalid, lost);
  return parsed.data;
}

type Read = { plan: PlanDocument } | { reason: string };

/** By path, for as long as the file's time and size stay: the route is read on every page view. */
const cache = new Map<string, { mtimeMs: number; size: number; read: Read }>();

function failed(file: string, e: unknown): Read {
  const reason = e instanceof Unshown ? e.shown : BROKEN_REASON.unreadable;
  console.error(`[craft-plans] ${file} is not shown: ${e instanceof Error ? e.message : String(e)}`);
  return { reason };
}

function cached(path: string, file: string, mtimeMs: number, size: number): Read {
  const hit = cache.get(path);
  if (hit && hit.mtimeMs === mtimeMs && hit.size === size) return hit.read;
  let read: Read;
  try {
    read = { plan: readPlan(path, size) };
  } catch (e: unknown) {
    read = failed(file, e);
  }
  cache.set(path, { mtimeMs, size, read });
  return read;
}

const isMissing = (e: unknown): boolean => e instanceof Error && "code" in e && (e.code === "ENOENT" || e.code === "ENOTDIR");

/** Null when there is no such folder; any other failure to list it is a fault and throws. */
function planFiles(dir: string): string[] | null {
  try {
    return readdirSync(dir).filter((f) => PLAN_FILE.test(f)).sort();
  } catch (e: unknown) {
    if (isMissing(e)) return null;
    throw e;
  }
}

interface Found {
  file: string;
  mtimeMs: number;
  size: number;
}

/** A file can vanish or be locked between the listing and the look at it. */
function found(dir: string, file: string, broken: BrokenPlan[]): Found[] {
  try {
    const { mtimeMs, size } = statSync(join(dir, file));
    return [{ file, mtimeMs, size }];
  } catch (e: unknown) {
    const read = failed(file, e);
    if ("reason" in read) broken.push({ file, reason: read.reason });
    return [];
  }
}

export function readPlanFolder(dir: string): PlanFolder {
  if (dir === "") return { state: "not-configured", plans: [], files: [], broken: [] };
  const files = planFiles(dir);
  if (files === null) {
    console.error(`[craft-plans] the plan folder is not a folder: ${dir}`);
    return { state: "no-folder", plans: [], files: [], broken: [] };
  }
  const shown: Array<{ file: string; plan: PlanDocument }> = [];
  const broken: BrokenPlan[] = [];
  const newest = files.flatMap((file) => found(dir, file, broken)).sort((a, b) => b.mtimeMs - a.mtimeMs);
  const older = newest.length - MAX_PLAN_FILES;
  if (older > 0) {
    console.error(`[craft-plans] ${older} files over the limit of ${MAX_PLAN_FILES} are not read`);
    broken.push({ file: `${older} more ${older === 1 ? "file" : "files"}`, reason: BROKEN_REASON.overLimit });
  }
  for (const { file, mtimeMs, size } of newest.slice(0, MAX_PLAN_FILES)) {
    const read = cached(join(dir, file), file, mtimeMs, size);
    if ("plan" in read) shown.push({ file, plan: read.plan });
    else broken.push({ file, reason: read.reason });
  }
  const present = new Set(newest.map(({ file }) => join(dir, file)));
  for (const path of cache.keys()) if (!present.has(path)) cache.delete(path);
  shown.sort((a, b) => b.plan.createdAt.localeCompare(a.plan.createdAt));
  return { state: "ready", plans: shown.map((s) => s.plan), files: shown.map((s) => s.file), broken };
}
