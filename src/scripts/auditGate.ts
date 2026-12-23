// Deploy gate: fail on any high/critical production advisory except the reviewed ones below.
// Plain `npm audit --audit-level=high` cannot express an exception, and cheerio's
// parser chain has no upstream fix yet (cheerio 1.2.0 is latest; domutils 4 breaks css-select 5).
import { execSync } from "node:child_process";

// Reviewed 2026-12-23. All three are denial-of-service on pathological HTML/feeds.
// cheerio only parses the forum pages we fetch from the official site (src/sources/patchNotes);
// domutils getFeed() is never called. Remove an entry once cheerio ships a fixed chain.
const ACCEPTED = new Map<string, string>([
  ["GHSA-42h4-gpjh-8xhf", "domutils removeSubsets CPU use (cheerio chain, no fix)"],
  ["GHSA-67qx-9g9r-35qr", "domutils getFeed (unused, cheerio chain, no fix)"],
  ["GHSA-wp8c-jm64-5g84", "parse5 low-surrogate DoS (cheerio chain, no fix)"],
]);

interface AuditVia { severity?: string; url?: string; title?: string }
interface AuditReport { vulnerabilities: Record<string, { via: Array<string | AuditVia> }> }

function readAudit(): AuditReport {
  let out: string;
  try {
    out = execSync("npm audit --omit=dev --json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (error) {
    // npm audit exits non-zero when it finds anything; the JSON is still on stdout.
    const stdout = (error as { stdout?: string }).stdout;
    if (!stdout) throw error;
    out = stdout;
  }
  return JSON.parse(out) as AuditReport;
}

function main(): void {
  const report = readAudit();
  const blocking: string[] = [];
  const accepted = new Set<string>();
  for (const [pkg, vuln] of Object.entries(report.vulnerabilities)) {
    for (const via of vuln.via) {
      if (typeof via === "string") continue;
      if (via.severity !== "high" && via.severity !== "critical") continue;
      const id = via.url?.split("/").pop() ?? "unknown";
      if (ACCEPTED.has(id)) accepted.add(id);
      else blocking.push(`${via.severity} ${pkg} ${id} ${via.title ?? ""}`);
    }
  }
  for (const id of accepted) console.log(`accepted: ${id} - ${ACCEPTED.get(id)}`);
  if (blocking.length > 0) {
    console.error(`Blocking advisories:\n${blocking.join("\n")}`);
    process.exit(1);
  }
  console.log("audit gate ok");
}

main();
