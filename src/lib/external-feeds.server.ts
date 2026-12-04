// Server-only integration layer that pulls LIVE vulnerability intelligence
// directly from two external, authoritative sources:
//
//  1. CVE.org / NVD  — the National Vulnerability Database's CVE API 2.0
//     (https://services.nvd.nist.gov/rest/json/cves/2.0). NVD enriches and
//     republishes every CVE Record issued by the CVE Program (cve.org),
//     including the CVSS score, affected vendor/product and description —
//     this is the standard machine-readable way to consume CVE.org data.
//
//  2. Rapid7 Blog — the official "Vulnerabilities and Exploits" RSS feed
//     (https://blog.rapid7.com/rss/), parsed and screened for posts that
//     reference specific CVEs or active exploitation.
//
// Results are upserted into Supabase (cve_records / rapid7_posts) and,
// for anything Critical/High or reported as exploited in the wild, a
// correlated incident is opened automatically in cyber_incidents so the
// rest of the platform (dashboard, correlation engine, notifications)
// picks it up with zero extra wiring.
import type { Database } from "@/integrations/supabase/types";
import { cleanEnv } from "@/lib/env";

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// ---------------------------------------------------------------------------
// 1. CVE.org (via the NVD CVE API 2.0)
// ---------------------------------------------------------------------------

const NVD_ENDPOINT = "https://services.nvd.nist.gov/rest/json/cves/2.0";

export interface LiveCve {
  cve_id: string;
  title: string;
  description: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  cvss: number | null;
  vendor: string | null;
  product: string | null;
  published: string | null;
  reference_url: string | null;
  year: number;
}

function cvssToSeverity(score: number | null): LiveCve["severity"] {
  if (score == null) return "Medium";
  if (score >= 9) return "Critical";
  if (score >= 7) return "High";
  if (score >= 4) return "Medium";
  return "Low";
}

interface NvdResponse {
  totalResults?: number;
  vulnerabilities?: Array<{
    cve: {
      id: string;
      published?: string;
      descriptions?: Array<{ lang: string; value: string }>;
      metrics?: {
        cvssMetricV31?: Array<{ cvssData: { baseScore: number } }>;
        cvssMetricV30?: Array<{ cvssData: { baseScore: number } }>;
        cvssMetricV2?: Array<{ cvssData: { baseScore: number } }>;
      };
      references?: Array<{ url: string }>;
      configurations?: Array<{
        nodes?: Array<{ cpeMatch?: Array<{ criteria: string }> }>;
      }>;
    };
  }>;
}

function mapNvdResponse(json: NvdResponse): LiveCve[] {
  return (json.vulnerabilities ?? []).map(({ cve }) => {
    const description =
      cve.descriptions?.find((d) => d.lang === "en")?.value ?? cve.descriptions?.[0]?.value ?? "";
    const cvss =
      cve.metrics?.cvssMetricV31?.[0]?.cvssData.baseScore ??
      cve.metrics?.cvssMetricV30?.[0]?.cvssData.baseScore ??
      cve.metrics?.cvssMetricV2?.[0]?.cvssData.baseScore ??
      null;

    // CPE criteria look like cpe:2.3:a:vendor:product:version:...
    const cpe = cve.configurations?.[0]?.nodes?.[0]?.cpeMatch?.[0]?.criteria;
    const cpeParts = cpe?.split(":") ?? [];
    const vendor = cpeParts[3] ? decodeURIComponent(cpeParts[3]).replace(/_/g, " ") : null;
    const product = cpeParts[4] ? decodeURIComponent(cpeParts[4]).replace(/_/g, " ") : null;

    return {
      cve_id: cve.id,
      title: description.slice(0, 140) || cve.id,
      description: description || "No description published yet.",
      severity: cvssToSeverity(cvss),
      cvss,
      vendor,
      product,
      published: cve.published ?? null,
      reference_url: cve.references?.[0]?.url ?? `https://www.cve.org/CVERecord?id=${cve.id}`,
      year: Number(cve.id.split("-")[1]) || new Date().getFullYear(),
    };
  });
}

function nvdHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = cleanEnv("NVD_API_KEY");
  if (apiKey) headers["apiKey"] = apiKey;
  return headers;
}

/**
 * Pulls CVE Records published in the last `days` days (default 7) directly
 * from the CVE Program's data as republished through the NVD API — the same
 * canonical CVE JSON 5.0 records hosted at cve.org / CVEProject/cvelistV5.
 */
export async function fetchLiveCves(days = 7, resultsPerPage = 50): Promise<LiveCve[]> {
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);

  const params = new URLSearchParams({
    pubStartDate: start.toISOString().replace(/\.\d+Z$/, ".000"),
    pubEndDate: end.toISOString().replace(/\.\d+Z$/, ".000"),
    resultsPerPage: String(resultsPerPage),
  });

  const res = await fetch(`${NVD_ENDPOINT}?${params.toString()}`, { headers: nvdHeaders() });
  if (!res.ok) {
    throw new Error(`NVD API request failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as NvdResponse;
  return mapNvdResponse(json);
}

/**
 * Pulls one page of the FULL historical CVE catalogue (no date filter),
 * ordered by NVD's internal index. Used by the backfill importer to walk
 * through all ~280k+ published CVEs in manageable batches — a single request
 * for "everything since 1999" isn't possible, NVD caps each response at
 * 2000 records (`resultsPerPage`).
 */
export async function fetchCvePage(
  startIndex: number,
  resultsPerPage = 2000,
): Promise<{ rows: LiveCve[]; totalResults: number }> {
  const params = new URLSearchParams({
    startIndex: String(startIndex),
    resultsPerPage: String(resultsPerPage),
  });

  const res = await fetch(`${NVD_ENDPOINT}?${params.toString()}`, { headers: nvdHeaders() });
  if (!res.ok) {
    if (res.status === 429) {
      throw new Error("NVD rate limit hit (429) — wait a moment before continuing the import.");
    }
    throw new Error(`NVD API request failed: ${res.status} ${res.statusText}`);
  }
  const json = (await res.json()) as NvdResponse;
  return { rows: mapNvdResponse(json), totalResults: json.totalResults ?? 0 };
}

/** Upserts fetched CVE records into the cve_records table. Returns how many were newly inserted. */
export async function upsertLiveCves(rows: LiveCve[]): Promise<{ inserted: number; total: number }> {
  if (rows.length === 0) return { inserted: 0, total: 0 };
  const client = await adminClient();

  const existing = await client
    .from("cve_records")
    .select("cve_id")
    .in(
      "cve_id",
      rows.map((r) => r.cve_id),
    );
  const existingIds = new Set((existing.data ?? []).map((r) => r.cve_id));

  const { error } = await client.from("cve_records").upsert(
    rows.map((r) => ({
      cve_id: r.cve_id,
      title: r.title,
      description: r.description,
      severity: r.severity,
      cvss: r.cvss,
      vendor: r.vendor,
      product: r.product,
      published: r.published,
      reference_url: r.reference_url,
      year: r.year,
    })),
    { onConflict: "cve_id" },
  );
  if (error) throw new Error(error.message);

  const inserted = rows.filter((r) => !existingIds.has(r.cve_id)).length;
  return { inserted, total: rows.length };
}

// ---------------------------------------------------------------------------
// Full historical CVE backfill (separate from the 7-day "Sync Live Feeds")
// ---------------------------------------------------------------------------

const BACKFILL_SOURCE = "cve.org.backfill";

export interface BackfillProgress {
  cursor: number;
  totalResults: number;
  imported: number;
  status: "idle" | "running" | "complete" | "error";
  error?: string;
  /** Whether NVD_API_KEY is configured server-side — lets the client safely
   * shorten its between-batch delay (50 req/30s vs 5 req/30s unauthenticated). */
  usingApiKey?: boolean;
}

function defaultProgress(): BackfillProgress {
  return { cursor: 0, totalResults: 0, imported: 0, status: "idle", usingApiKey: !!cleanEnv("NVD_API_KEY") };
}

export async function getBackfillProgress(): Promise<BackfillProgress> {
  const client = await adminClient();
  const { data } = await client.from("feed_sync_status").select("last_result").eq("source", BACKFILL_SOURCE).maybeSingle();
  if (!data?.last_result) return defaultProgress();
  return { ...defaultProgress(), ...(data.last_result as Partial<BackfillProgress>) };
}

async function saveBackfillProgress(progress: BackfillProgress) {
  const client = await adminClient();
  await client.from("feed_sync_status").upsert({
    source: BACKFILL_SOURCE,
    status: progress.status,
    last_synced_at: new Date().toISOString(),
    last_result: progress as unknown as Database["public"]["Tables"]["feed_sync_status"]["Insert"]["last_result"],
  });
}

/**
 * Imports ONE batch (up to 2000 records) of the full historical CVE
 * catalogue, resuming from wherever the last batch left off. Call this
 * repeatedly (the UI loops it with a short delay between calls to respect
 * NVD's rate limit) until `status` comes back "complete".
 */
export async function runCveBackfillBatch(resultsPerPage = 2000): Promise<BackfillProgress> {
  const progress = await getBackfillProgress();
  if (progress.status === "complete") return progress;

  try {
    const { rows, totalResults } = await fetchCvePage(progress.cursor, resultsPerPage);
    await upsertLiveCves(rows);

    const nextCursor = progress.cursor + rows.length;
    const next: BackfillProgress = {
      cursor: nextCursor,
      totalResults,
      imported: progress.imported + rows.length,
      status: rows.length === 0 || nextCursor >= totalResults ? "complete" : "running",
      usingApiKey: !!cleanEnv("NVD_API_KEY"),
    };
    await saveBackfillProgress(next);
    if (next.status === "complete") {
      const { createNotification } = await import("./data");
      createNotification(
        "CVE historical backfill complete",
        `Imported ${next.imported.toLocaleString()} historical CVE records from CVE.org into the database.`,
        "success",
      ).catch(() => {});
    }
    return next;
  } catch (err) {
    const failed: BackfillProgress = {
      ...progress,
      status: "error",
      error: err instanceof Error ? err.message : "Unknown error during CVE backfill.",
    };
    await saveBackfillProgress(failed);
    throw err;
  }
}

/** Resets backfill progress to start over from the beginning. */
export async function resetBackfillProgress(): Promise<void> {
  await saveBackfillProgress(defaultProgress());
}

// ---------------------------------------------------------------------------
// 2. Rapid7 Blog (RSS)
// ---------------------------------------------------------------------------

const RAPID7_RSS = "https://blog.rapid7.com/rss/";

export interface LiveRapid7Post {
  slug: string;
  url: string;
  title: string;
  summary: string;
  technical: string;
  mitigation: string;
  published: string;
  author: string;
  cves: string[];
  cvss: number | null;
  severity: "Critical" | "High" | "Medium" | "Info";
  tags: string[];
}

function stripHtml(html: string): string {
  return html
    .replace(/<!\[CDATA\[/g, "")
    .replace(/\]\]>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function tagBody(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? match[1] : null;
}

function slugFromUrl(url: string): string {
  const path = url.replace(/\/$/, "").split("/");
  return path[path.length - 1] || url;
}

function severityFromText(text: string): LiveRapid7Post["severity"] {
  const t = text.toLowerCase();
  if (/critical|actively exploited|zero-day|zero day|ransomware/.test(t)) return "Critical";
  if (/high severity|remote code execution|\brce\b|exploit(ed)? in the wild/.test(t)) return "High";
  if (/vulnerabilit|cve-|patch|disclos/.test(t)) return "Medium";
  return "Info";
}

/**
 * Fetches and parses the public Rapid7 blog RSS feed (no auth required).
 * A lightweight regex-based parser is used instead of a dependency since RSS
 * 2.0's <item> structure is simple and consistent.
 */
export async function fetchRapid7Feed(limit = 20): Promise<LiveRapid7Post[]> {
  const res = await fetch(RAPID7_RSS, {
    headers: { Accept: "application/rss+xml, application/xml, text/xml" },
  });
  if (!res.ok) {
    throw new Error(`Rapid7 RSS request failed: ${res.status} ${res.statusText}`);
  }
  const xml = await res.text();
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];

  return items.slice(0, limit).map((item) => {
    const title = stripHtml(tagBody(item, "title") ?? "Untitled");
    const link = stripHtml(tagBody(item, "link") ?? "");
    const pubDate = tagBody(item, "pubDate");
    const description = stripHtml(
      tagBody(item, "content:encoded") ?? tagBody(item, "description") ?? "",
    );
    const categories = [...item.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((m) =>
      stripHtml(m[1]),
    );
    const creator = stripHtml(tagBody(item, "dc:creator") ?? "Rapid7");

    const cves = [...new Set((title + " " + description).toUpperCase().match(/CVE-\d{4}-\d{4,7}/g) ?? [])];
    const severity = severityFromText(`${title} ${description} ${categories.join(" ")}`);

    return {
      slug: slugFromUrl(link || title),
      url: link,
      title,
      summary: description.slice(0, 320),
      technical: description.slice(0, 1000),
      mitigation:
        cves.length > 0
          ? `Apply the vendor patch for ${cves.join(", ")} and confirm via the CVE Database page.`
          : "Review the full Rapid7 write-up and apply the recommended vendor guidance.",
      published: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
      author: creator,
      cves,
      cvss: null,
      severity,
      tags: categories.length ? categories : ["Rapid7"],
    };
  });
}

/** Upserts fetched Rapid7 posts into the rapid7_posts table. Returns how many were newly inserted. */
export async function upsertRapid7Posts(
  rows: LiveRapid7Post[],
): Promise<{ inserted: number; total: number }> {
  if (rows.length === 0) return { inserted: 0, total: 0 };
  const client = await adminClient();

  const existing = await client
    .from("rapid7_posts")
    .select("slug")
    .in(
      "slug",
      rows.map((r) => r.slug),
    );
  const existingSlugs = new Set((existing.data ?? []).map((r) => r.slug));

  const { error } = await client.from("rapid7_posts").upsert(
    rows.map((r) => ({
      slug: r.slug,
      url: r.url,
      title: r.title,
      summary: r.summary,
      technical: r.technical,
      mitigation: r.mitigation,
      published: r.published,
      author: r.author,
      cves: r.cves,
      cvss: r.cvss,
      severity: r.severity,
      tags: r.tags,
      source: "Rapid7 Blog Live Feed",
    })),
    { onConflict: "slug" },
  );
  if (error) throw new Error(error.message);

  const inserted = rows.filter((r) => !existingSlugs.has(r.slug)).length;
  return { inserted, total: rows.length };
}

// ---------------------------------------------------------------------------
// 3. Orchestration: sync both feeds, auto-open incidents, record status
// ---------------------------------------------------------------------------

async function recordSyncStatus(source: string, status: string, result: Record<string, unknown>) {
  try {
    const client = await adminClient();
    await client.from("feed_sync_status").upsert({
      source,
      status,
      last_synced_at: new Date().toISOString(),
      last_result: result as unknown as Database["public"]["Tables"]["feed_sync_status"]["Insert"]["last_result"],
    });
  } catch (err) {
    // Non-critical bookkeeping — e.g. SUPABASE_SERVICE_ROLE_KEY not configured
    // locally, or the migration hasn't been applied yet. Never let this break
    // the actual sync.
    console.warn(`[external-feeds] could not record sync status for ${source}:`, err);
  }
}

async function autoOpenIncidentsFromCves(rows: LiveCve[]) {
  const { dbCreateIncident, dbListIncidents } = await import("./incidents.server");
  const candidates = rows.filter((r) => r.severity === "Critical" || r.severity === "High");
  if (candidates.length === 0) return 0;

  const existing = await dbListIncidents();
  const existingRefs = new Set(
    existing.map((i) => `${i.source ?? ""}|${i.reference_url ?? ""}`.toLowerCase()),
  );

  let created = 0;
  for (const cve of candidates.slice(0, 10)) {
    const key = `cve.org live feed|${(cve.reference_url ?? cve.cve_id).toLowerCase()}`;
    if (existingRefs.has(key)) continue;
    await dbCreateIncident({
      title: `${cve.cve_id}: ${cve.title}`,
      severity: cve.severity,
      status: "New",
      source: "CVE.org Live Feed",
      confidentiality: "Internal",
      affected_systems: [cve.vendor, cve.product].filter(Boolean).join(" ") || "Unknown",
      description: cve.description,
      known_ioc_count: 0,
      // Never attribute this to whoever happened to click "Sync" — it wasn't
      // personally reported by them, and doing so was polluting their
      // "My Incidents" view with auto-generated feed noise.
      reporter: "Automated Feed Sync",
    });
    created += 1;
  }
  return created;
}

async function autoOpenIncidentsFromRapid7(rows: LiveRapid7Post[]) {
  const { dbCreateIncident, dbListIncidents } = await import("./incidents.server");
  const candidates = rows.filter(
    (r) => r.severity === "Critical" || r.severity === "High" || r.cves.length > 0,
  );
  if (candidates.length === 0) return 0;

  const existing = await dbListIncidents();
  const existingRefs = new Set(
    existing.map((i) => `${i.source ?? ""}|${i.reference_url ?? ""}`.toLowerCase()),
  );

  let created = 0;
  for (const post of candidates.slice(0, 10)) {
    const key = `rapid7 blog live feed|${post.url.toLowerCase()}`;
    if (existingRefs.has(key)) continue;
    await dbCreateIncident({
      title: post.title,
      severity: post.severity === "Info" ? "Low" : post.severity,
      status: "New",
      source: "Rapid7 Blog Live Feed",
      confidentiality: "Internal",
      affected_systems: post.cves.join(", ") || "Unknown",
      description: post.summary,
      known_ioc_count: post.cves.length,
      reporter: "Automated Feed Sync",
    });
    created += 1;
  }
  return created;
}

export interface SyncSummary {
  cve: { fetched: number; inserted: number };
  rapid7: { fetched: number; inserted: number };
  incidentsCreated: number;
  syncedAt: string;
}

/** Runs a full sync of both external sources and opens incidents for anything urgent. */
export async function syncExternalFeeds(): Promise<SyncSummary> {
  const [cveResult, rapid7Result] = await Promise.allSettled([
    fetchLiveCves(7).then(async (rows) => {
      const { inserted } = await upsertLiveCves(rows);
      await recordSyncStatus("cve.org", "active", { fetched: rows.length, inserted });
      return { rows, inserted };
    }),
    fetchRapid7Feed(20).then(async (rows) => {
      const { inserted } = await upsertRapid7Posts(rows);
      await recordSyncStatus("rapid7", "active", { fetched: rows.length, inserted });
      return { rows, inserted };
    }),
  ]);

  const cveRows = cveResult.status === "fulfilled" ? cveResult.value.rows : [];
  const cveInserted = cveResult.status === "fulfilled" ? cveResult.value.inserted : 0;
  const rapid7Rows = rapid7Result.status === "fulfilled" ? rapid7Result.value.rows : [];
  const rapid7Inserted = rapid7Result.status === "fulfilled" ? rapid7Result.value.inserted : 0;

  if (cveResult.status === "rejected") {
    await recordSyncStatus("cve.org", "error", { error: String(cveResult.reason) });
  }
  if (rapid7Result.status === "rejected") {
    await recordSyncStatus("rapid7", "error", { error: String(rapid7Result.reason) });
  }

  const [cveIncidents, rapid7Incidents] = await Promise.all([
    autoOpenIncidentsFromCves(cveRows).catch(() => 0),
    autoOpenIncidentsFromRapid7(rapid7Rows).catch(() => 0),
  ]);

  const totalIncidents = cveIncidents + rapid7Incidents;
  if (cveInserted > 0 || rapid7Inserted > 0) {
    const { createNotification } = await import("./data");
    createNotification(
      "Live feed sync complete",
      `${cveInserted} new CVE(s) from CVE.org, ${rapid7Inserted} new Rapid7 post(s)` +
        (totalIncidents > 0 ? `, ${totalIncidents} incident(s) auto-opened for Critical/High findings.` : "."),
      totalIncidents > 0 ? "warning" : "success",
    ).catch(() => {});
  }

  return {
    cve: { fetched: cveRows.length, inserted: cveInserted },
    rapid7: { fetched: rapid7Rows.length, inserted: rapid7Inserted },
    incidentsCreated: totalIncidents,
    syncedAt: new Date().toISOString(),
  };
}

export async function getFeedSyncStatus() {
  try {
    const client = await adminClient();
    const { data, error } = await client.from("feed_sync_status").select("*");
    if (error) throw new Error(error.message);
    return data ?? [];
  } catch (err) {
    // Missing SUPABASE_SERVICE_ROLE_KEY locally, or the migration hasn't been
    // applied yet — degrade to "no status" instead of failing the request.
    console.warn("[external-feeds] could not read feed sync status:", err);
    return [];
  }
}
