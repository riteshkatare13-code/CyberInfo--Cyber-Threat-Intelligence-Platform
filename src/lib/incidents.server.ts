// Server-only data access for the cyber incident catalogue stored in Supabase.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type {
  Incident,
  IOC,
  Technique,
  TimelineEvent,
  SimilarIncident,
  Recommendation,
} from "./types";

type Row = Database["public"]["Tables"]["cyber_incidents"]["Row"];

function publicClient() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(process.env.SUPABASE_URL!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

function toIncident(row: Row): Incident {
  return {
    id: row.id,
    title: row.title,
    category: row.category ?? "Uncategorized",
    system: row.system ?? row.affected_systems ?? "Unknown",
    description: row.description,
    iocs: (row.iocs as unknown as IOC[]) ?? [],
    similar_incidents: (row.similar_incidents as unknown as SimilarIncident[]) ?? [],
    techniques: (row.techniques as unknown as Technique[]) ?? [],
    recommendations: (row.recommendations as unknown as (string | Recommendation)[]) ?? [],
    timeline: (row.timeline as unknown as TimelineEvent[]) ?? [],
    risk_score: row.risk_score,
    severity: row.severity as Incident["severity"],
    status: row.status,
    reported_by: row.reported_by ?? "System",
    created_at: row.created_at,
    updated_at: row.updated_at ?? undefined,
    assigned_to: row.assigned_to ?? undefined,
    source: row.source ?? undefined,
    reference_url: row.reference_url ?? undefined,
    affected_systems: row.affected_systems ?? undefined,
    priority: row.priority ?? undefined,
    confidentiality: row.confidentiality ?? undefined,
    known_ioc_count: row.known_ioc_count,
    entities: (row.entities as unknown as Incident["entities"]) ?? undefined,
    risk_assessment: (row.risk_assessment as unknown as Incident["risk_assessment"]) ?? undefined,
    ai_processed_at: row.ai_processed_at ?? undefined,
  };
}

/** Statuses that sit outside the normal incident lifecycle: a standard
 * user's report awaiting SOC analyst sign-off, or one an analyst turned
 * down. Neither should appear in the operational incident set (dashboard,
 * stats, search, correlation) until an analyst has acted on it. */
export const REVIEW_QUEUE_STATUSES = ["Pending Verification", "Rejected"] as const;

export async function dbListIncidents(): Promise<Incident[]> {
  const { data, error } = await publicClient()
    .from("cyber_incidents")
    .select("*")
    .not("status", "in", `(${REVIEW_QUEUE_STATUSES.join(",")})`)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toIncident);
}

/** SOC-analyst review queue: standard-user-submitted incidents awaiting
 * verification, plus previously rejected ones kept for reference/re-review. */
export async function dbListReviewQueue(): Promise<Incident[]> {
  const { data, error } = await publicClient()
    .from("cyber_incidents")
    .select("*")
    .in("status", [...REVIEW_QUEUE_STATUSES])
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toIncident);
}

export async function dbGetIncident(id: string): Promise<Incident | null> {
  const { data, error } = await publicClient()
    .from("cyber_incidents")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toIncident(data) : null;
}

/** Permanently deletes an incident. Uses the service-role client since the
 * public RLS policy only grants SELECT — deletes are an analyst-only action
 * enforced at the server-function layer (see incidents.delete permission). */
export async function dbDeleteIncident(id: string): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("cyber_incidents").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

export async function dbSearchIncidents(query: string): Promise<Incident[]> {
  const q = query.trim();
  if (!q) return dbListIncidents();
  const like = `%${q.replace(/[%,]/g, " ")}%`;
  const { data, error } = await publicClient()
    .from("cyber_incidents")
    .select("*")
    .not("status", "in", `(${REVIEW_QUEUE_STATUSES.join(",")})`)
    .or(
      `id.ilike.${like},title.ilike.${like},description.ilike.${like},category.ilike.${like},system.ilike.${like},severity.ilike.${like},status.ilike.${like}`,
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toIncident);
}

export function statsFrom(incidents: Incident[]) {
  const count = (s: string) => incidents.filter((i) => i.severity === s).length;
  const open = incidents.filter((i) => !/resolved|closed/i.test(i.status)).length;
  const avg = incidents.length
    ? Math.round(incidents.reduce((sum, i) => sum + (i.risk_score ?? 0), 0) / incidents.length)
    : 0;
  return {
    total: incidents.length,
    open,
    resolved: incidents.length - open,
    avg_risk: avg,
    critical: count("Critical"),
    high: count("High"),
    medium: count("Medium"),
    low: count("Low"),
    info: count("Info"),
  };
}

function severityToPriority(severity: string): string {
  switch (severity) {
    case "Critical":
      return "P1 — Critical";
    case "High":
      return "P2 — High Impact";
    case "Medium":
      return "P3 — Medium Impact";
    case "Low":
      return "P4 — Low Impact";
    default:
      return "P3 — Medium Impact";
  }
}

const riskBySeverity: Record<string, number> = {
  Critical: 92,
  High: 78,
  Medium: 55,
  Low: 32,
  Info: 15,
};

export async function dbCreateIncident(input: {
  title: string;
  severity: string;
  status: string;
  source: string;
  priority?: string;
  confidentiality: string;
  affected_systems?: string;
  description: string;
  known_ioc_count: number;
  technique?: string;
  assigned_to?: string;
  /** Verified session user who uploaded the incident. */
  reporter?: string;
}): Promise<Incident> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const now = new Date().toISOString();
  const year = new Date().getFullYear();
  const prefix = `INC-${year}-`;

  // Derive the next number from the highest existing suffix rather than a row
  // count. A count collides as soon as any row is deleted, imported with a gap,
  // or two requests land at once.
  const nextId = async (bump: number): Promise<string> => {
    const { data: rows } = await supabaseAdmin
      .from("cyber_incidents")
      .select("id")
      .like("id", `${prefix}%`)
      .order("id", { ascending: false })
      .limit(50);
    let max = 0;
    for (const r of rows ?? []) {
      const n = parseInt(String(r.id).slice(prefix.length), 10);
      if (Number.isFinite(n) && n > max) max = n;
    }
    return `${prefix}${String(max + 1 + bump).padStart(4, "0")}`;
  };

  const techniques = input.technique
    ? [{ id: input.technique.split(" ")[0], name: input.technique.split(" ").slice(1).join(" ") }]
    : [];

  let data: any = null;
  let error: { code?: string; message: string } | null = null;
  // Retry on a primary-key collision (concurrent creates) with a fresh id.
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = await nextId(attempt);
    const res = await supabaseAdmin
      .from("cyber_incidents")
      .insert({
        id,
        title: input.title,
        category: "Manual Report",
        system: input.affected_systems ?? "Unknown",
        description: input.description,
        techniques,
        timeline: [
          {
            timestamp: now,
            action: "Incident created",
            actor: input.reporter ?? "SOC Analyst",
            details: "Incident logged manually.",
          },
        ],
        risk_score: riskBySeverity[input.severity] ?? 50,
        severity: input.severity,
        status: input.status,
        reported_by: input.reporter ?? "SOC Analyst",
        assigned_to: input.assigned_to ?? null,
        source: input.source,
        affected_systems: input.affected_systems ?? null,
        priority: input.priority ?? severityToPriority(input.severity),
        confidentiality: input.confidentiality,
        known_ioc_count: input.known_ioc_count,
        created_at: now,
        updated_at: now,
      })
      .select("*")
      .single();
    data = res.data;
    error = res.error;
    if (!error || error.code !== "23505") break;
  }
  if (error) throw new Error(error.message);
  const incident = toIncident(data);

  // Real notification for a real event — never let this block creation.
  const { createNotification } = await import("./data");
  const severityType = incident.severity === "Critical" ? "alert" : incident.severity === "High" ? "warning" : "info";
  createNotification(
    `New ${incident.severity.toLowerCase()} severity incident: ${incident.id}`,
    `"${incident.title}" was reported by ${incident.reported_by} (source: ${incident.source ?? "Manual Report"}).`,
    severityType,
  ).catch(() => {});

  return incident;
}

async function appendTimeline(id: string, event: TimelineEvent, patch: Record<string, unknown>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: current, error: readError } = await supabaseAdmin
    .from("cyber_incidents")
    .select("timeline")
    .eq("id", id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);
  if (!current) throw new Error("Incident not found");
  const timeline = [...((current.timeline as unknown as TimelineEvent[]) ?? []), event];
  const { data, error } = await supabaseAdmin
    .from("cyber_incidents")
    .update({
      ...patch,
      timeline:
        timeline as unknown as Database["public"]["Tables"]["cyber_incidents"]["Update"]["timeline"],
      updated_at: event.timestamp,
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return toIncident(data);
}

export function dbUpdateStatus(id: string, status: string, actor: string) {
  return appendTimeline(
    id,
    {
      timestamp: new Date().toISOString(),
      action: `Status changed to ${status}`,
      actor,
      details: `Status updated to ${status}.`,
    },
    { status },
  );
}

/**
 * SOC-analyst decision on a standard user's submitted incident. Approving
 * moves it out of "Pending Verification" and into the normal lifecycle
 * (visible in the dashboard, stats, search, correlation from then on).
 * Rejecting keeps it out of the operational incident set permanently, but
 * preserves the record and timeline for audit purposes.
 */
export function dbVerifyIncident(
  id: string,
  action: "approve" | "reject",
  analystName: string,
  options?: { status?: string; note?: string },
) {
  const newStatus = action === "approve" ? options?.status || "New" : "Rejected";
  const detail =
    action === "approve"
      ? `Verified and approved by ${analystName}.${options?.note ? ` Note: ${options.note}` : ""}`
      : `Rejected by ${analystName}.${options?.note ? ` Reason: ${options.note}` : ""}`;
  return appendTimeline(
    id,
    {
      timestamp: new Date().toISOString(),
      action: action === "approve" ? "Incident verified and approved" : "Incident rejected",
      actor: analystName,
      details: detail,
    },
    { status: newStatus },
  );
}

export function dbAssignIncident(id: string, analystName: string) {
  return appendTimeline(
    id,
    {
      timestamp: new Date().toISOString(),
      action: "Incident assigned",
      actor: "System",
      details: `Assigned to ${analystName}.`,
    },
    { assigned_to: analystName },
  );
}

// ---------------------------------------------------------------------------
// Analyst-uploaded incidents + on-demand correlation engine
// ---------------------------------------------------------------------------

/** Incidents uploaded by a specific analyst (matched on the verified session name). */
const AUTOMATED_SOURCES = ["CVE.org Live Feed", "Rapid7 Blog Live Feed"];

/** Incidents personally reported by this analyst — excludes anything opened
 * automatically by the external feed sync, even if it's ever mis-tagged
 * with their name as reporter, so "My Incidents" only ever shows things a
 * human actually uploaded. */
export async function dbListIncidentsByReporter(reporter: string): Promise<Incident[]> {
  const { data, error } = await publicClient()
    .from("cyber_incidents")
    .select("*")
    .eq("reported_by", reporter)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(error.message);
  // Filtered in application code rather than SQL NOT IN — a nullable
  // `source` column would otherwise be silently excluded by NOT IN's
  // three-valued NULL logic, hiding legitimately-reported incidents that
  // simply never had a source set.
  return (data ?? [])
    .filter((row) => !row.source || !AUTOMATED_SOURCES.includes(row.source))
    .map(toIncident);
}

export interface CorrelationMatch {
  incident: Incident;
  score: number;
  reasons: string[];
  shared_techniques: string[];
  shared_iocs: string[];
}

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "in",
  "on",
  "for",
  "with",
  "by",
  "from",
  "at",
  "is",
  "are",
  "was",
  "were",
  "that",
  "this",
  "its",
  "it",
  "as",
  "after",
  "into",
  "via",
  "using",
  "new",
  "attack",
  "attacks",
  "incident",
  "incidents",
  "security",
  "cyber",
  "vulnerability",
  "vulnerabilities",
  "report",
  "reported",
]);

function keywords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOP_WORDS.has(w)),
  );
}

function cveIds(incident: Incident): string[] {
  const blob = `${incident.id} ${incident.title} ${incident.description} ${incident.iocs.map((i) => i.value).join(" ")}`;
  return [...new Set(blob.toUpperCase().match(/CVE-\d{4}-\d{4,7}/g) ?? [])];
}

/**
 * Correlates one uploaded incident against the whole catalogue.
 * Scoring blends MITRE technique overlap, shared IOCs/CVEs, system + category
 * affinity and keyword similarity, so analysts get an explainable result.
 */
export async function dbCorrelateIncident(id: string): Promise<{
  incident: Incident;
  matches: CorrelationMatch[];
  cve_matches: CveMatch[];
  rapid7_matches: Rapid7Match[];
  scanned: { incidents: number; cve: number; rapid7: number };
}> {
  const source = await dbGetIncident(id);
  if (!source) throw new Error("Incident not found");

  const pool = await dbListIncidents();
  const srcTech = new Set(source.techniques.map((t) => t.id).filter(Boolean));
  const srcIocs = new Set(source.iocs.map((i) => i.value.toLowerCase()).filter(Boolean));
  const srcCves = new Set(cveIds(source));
  const srcWords = keywords(
    `${source.title} ${source.description} ${source.affected_systems ?? ""}`,
  );

  const matches: CorrelationMatch[] = [];

  for (const candidate of pool) {
    if (candidate.id === source.id) continue;
    let score = 0;
    const reasons: string[] = [];

    const sharedTech = candidate.techniques.map((t) => t.id).filter((t) => t && srcTech.has(t));
    if (sharedTech.length) {
      score += Math.min(35, sharedTech.length * 20);
      reasons.push(
        `Shares MITRE technique${sharedTech.length > 1 ? "s" : ""} ${sharedTech.join(", ")}`,
      );
    }

    const sharedIocs = candidate.iocs
      .map((i) => i.value)
      .filter((v) => v && srcIocs.has(v.toLowerCase()));
    if (sharedIocs.length) {
      score += Math.min(30, sharedIocs.length * 15);
      reasons.push(
        `${sharedIocs.length} shared indicator${sharedIocs.length > 1 ? "s" : ""} of compromise`,
      );
    }

    const sharedCves = cveIds(candidate).filter((c) => srcCves.has(c));
    if (sharedCves.length) {
      score += Math.min(30, sharedCves.length * 20);
      reasons.push(`Same CVE reference ${sharedCves.join(", ")}`);
    }

    if (source.category && candidate.category && candidate.category === source.category) {
      score += 10;
      reasons.push(`Same attack category (${candidate.category})`);
    }

    const srcSystem = (source.affected_systems ?? source.system ?? "").toLowerCase();
    const candSystem = (candidate.affected_systems ?? candidate.system ?? "").toLowerCase();
    if (
      srcSystem &&
      candSystem &&
      (srcSystem === candSystem || srcSystem.includes(candSystem) || candSystem.includes(srcSystem))
    ) {
      score += 10;
      reasons.push("Overlapping affected systems");
    }

    const candWords = keywords(
      `${candidate.title} ${candidate.description} ${candidate.affected_systems ?? ""}`,
    );
    const overlap = [...srcWords].filter((w) => candWords.has(w));
    if (overlap.length >= 2) {
      score += Math.min(20, overlap.length * 4);
      reasons.push(`Similar narrative: ${overlap.slice(0, 4).join(", ")}`);
    }

    if (candidate.severity === source.severity && score > 0) {
      score += 5;
      reasons.push(`Matching severity (${candidate.severity})`);
    }

    if (score >= 20 && reasons.length) {
      matches.push({
        incident: candidate,
        score: Math.min(99, Math.round(score)),
        reasons,
        shared_techniques: sharedTech,
        shared_iocs: [...new Set([...sharedIocs, ...sharedCves])],
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);

  const [cve, rapid7] = await Promise.all([
    correlateCves(source, srcCves, srcWords),
    correlateRapid7(source, srcCves, srcWords),
  ]);

  return {
    incident: source,
    matches: matches.slice(0, 25),
    cve_matches: cve.matches,
    rapid7_matches: rapid7.matches,
    scanned: { incidents: pool.length, cve: cve.scanned, rapid7: rapid7.scanned },
  };
}

// ---- CVE catalogue correlation -------------------------------------------

export interface CveMatch {
  cve_id: string;
  title: string;
  severity: string;
  cvss: number | null;
  vendor: string | null;
  product: string | null;
  published: string | null;
  reference_url: string | null;
  score: number;
  reasons: string[];
}

function topKeywords(words: Set<string>, limit: number): string[] {
  return [...words].sort((a, b) => b.length - a.length).slice(0, limit);
}

async function correlateCves(
  source: Incident,
  srcCves: Set<string>,
  srcWords: Set<string>,
): Promise<{ matches: CveMatch[]; scanned: number }> {
  const client = publicClient();
  const terms = topKeywords(srcWords, 4);
  const vendorTerm = (source.affected_systems ?? source.system ?? "").split(/[^A-Za-z0-9]+/)[0];

  const queries: Promise<{ data: unknown[] | null }>[] = [];

  if (srcCves.size > 0) {
    queries.push(
      client
        .from("cve_records")
        .select("cve_id,title,description,severity,cvss,vendor,product,published,reference_url")
        .in("cve_id", [...srcCves])
        .limit(25) as unknown as Promise<{ data: unknown[] | null }>,
    );
  }

  const orTerms = [...terms, ...(vendorTerm && vendorTerm.length > 3 ? [vendorTerm] : [])];
  if (orTerms.length) {
    const filter = orTerms
      .map((t) => {
        const like = `%${t.replace(/[%,()]/g, " ")}%`;
        return `title.ilike.${like},vendor.ilike.${like},product.ilike.${like}`;
      })
      .join(",");
    queries.push(
      client
        .from("cve_records")
        .select("cve_id,title,description,severity,cvss,vendor,product,published,reference_url")
        .or(filter)
        .order("cvss", { ascending: false, nullsFirst: false })
        .limit(60) as unknown as Promise<{ data: unknown[] | null }>,
    );
  }

  const results = await Promise.all(queries);
  const rows = results.flatMap((r) => (r.data ?? []) as Record<string, unknown>[]);

  const seen = new Set<string>();
  const matches: CveMatch[] = [];

  for (const row of rows) {
    const cveId = String(row["cve_id"] ?? "");
    if (!cveId || seen.has(cveId)) continue;
    seen.add(cveId);

    let score = 0;
    const reasons: string[] = [];

    if (srcCves.has(cveId)) {
      score += 60;
      reasons.push("Referenced directly by the incident");
    }

    const haystack = `${row["title"] ?? ""} ${row["description"] ?? ""} ${row["vendor"] ?? ""} ${row["product"] ?? ""}`;
    const candWords = keywords(haystack);
    const overlap = [...srcWords].filter((w) => candWords.has(w));
    if (overlap.length) {
      score += Math.min(30, overlap.length * 8);
      reasons.push(`Matches incident terms: ${overlap.slice(0, 4).join(", ")}`);
    }

    const vendor = String(row["vendor"] ?? "").toLowerCase();
    const affected = (source.affected_systems ?? source.system ?? "").toLowerCase();
    if (vendor && affected && affected.includes(vendor)) {
      score += 15;
      reasons.push(`Affects ${row["vendor"]} — listed in affected systems`);
    }

    const cvss = row["cvss"] == null ? null : Number(row["cvss"]);
    if (cvss != null && cvss >= 9 && score > 0) {
      score += 5;
      reasons.push(`Critical CVSS ${cvss.toFixed(1)}`);
    }

    if (score >= 20 && reasons.length) {
      matches.push({
        cve_id: cveId,
        title: String(row["title"] ?? cveId),
        severity: String(row["severity"] ?? "Unknown"),
        cvss,
        vendor: (row["vendor"] as string) ?? null,
        product: (row["product"] as string) ?? null,
        published: (row["published"] as string) ?? null,
        reference_url: (row["reference_url"] as string) ?? null,
        score: Math.min(99, Math.round(score)),
        reasons,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return { matches: matches.slice(0, 15), scanned: rows.length };
}

// ---- Rapid7 research correlation -----------------------------------------

export interface Rapid7Match {
  slug: string;
  url: string;
  title: string;
  summary: string;
  mitigation: string;
  severity: string;
  cvss: number | null;
  published: string;
  cves: string[];
  tags: string[];
  score: number;
  reasons: string[];
}

async function correlateRapid7(
  source: Incident,
  srcCves: Set<string>,
  srcWords: Set<string>,
): Promise<{ matches: Rapid7Match[]; scanned: number }> {
  const { allRapid7Posts } = await import("./rapid7.server");
  const posts = await allRapid7Posts();
  const matches: Rapid7Match[] = [];

  for (const post of posts) {
    let score = 0;
    const reasons: string[] = [];

    const sharedCves = post.cves.filter((c) => srcCves.has(c.toUpperCase()));
    if (sharedCves.length) {
      score += 55;
      reasons.push(`Covers ${sharedCves.join(", ")} from this incident`);
    }

    const candWords = keywords(`${post.title} ${post.summary} ${post.tags.join(" ")}`);
    const overlap = [...srcWords].filter((w) => candWords.has(w));
    if (overlap.length >= 2) {
      score += Math.min(35, overlap.length * 9);
      reasons.push(`Research overlaps on: ${overlap.slice(0, 4).join(", ")}`);
    }

    if (post.severity === source.severity && score > 0) {
      score += 5;
      reasons.push(`Matching severity (${post.severity})`);
    }

    if (post.tags.includes("Exploited in the Wild") && score > 0) {
      score += 5;
      reasons.push("Rapid7 reports active exploitation");
    }

    if (score >= 25 && reasons.length) {
      matches.push({
        slug: post.slug,
        url: post.url,
        title: post.title,
        summary: post.summary,
        mitigation: post.mitigation,
        severity: post.severity,
        cvss: post.cvss,
        published: post.published,
        cves: post.cves,
        tags: post.tags,
        score: Math.min(99, Math.round(score)),
        reasons,
      });
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return { matches: matches.slice(0, 12), scanned: posts.length };
}