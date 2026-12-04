// Public threat-intel feed: every IP / domain / hash / URL our AI/NLP
// pipeline has extracted from Critical or High severity incidents, ready to
// be polled by a real firewall, DNS sinkhole, or EDR agent for automated
// blocking. This deliberately bypasses TanStack Start's session-gated
// server functions — it's a plain Nitro/h3 API route (server/api/**) so
// non-browser clients (firewalls, cron jobs, curl) can hit it with a bare
// GET request and no cookies.
//
//   GET /api/blocklist.json                → full JSON feed (default)
//   GET /api/blocklist.json?format=plain    → newline-delimited list
//   GET /api/blocklist.json?type=ip         → only one indicator type
//   GET /api/blocklist.json?type=ip&format=plain
//     → exactly what Palo Alto/Fortinet "External Dynamic List" and most
//       DNS sinkholes expect: one indicator per line, nothing else.
//
// If BLOCKLIST_API_TOKEN is set in the environment, callers must supply it
// as ?token=... — otherwise the feed is open (fine for a local demo, set
// the token before exposing this publicly).
import { defineEventHandler, getQuery, setResponseHeader, createError } from "h3";

type IndicatorType = "ip" | "domain" | "hash" | "url";
const INDICATOR_TYPES: IndicatorType[] = ["ip", "domain", "hash", "url"];

interface BlocklistEntry {
  type: IndicatorType;
  value: string;
  incident_id: string;
  incident_title: string;
  severity: string;
  detected_at: string;
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  const requiredToken = process.env.BLOCKLIST_API_TOKEN;
  if (requiredToken && query.token !== requiredToken) {
    throw createError({ statusCode: 401, statusMessage: "Missing or invalid token" });
  }

  const requestedType = typeof query.type === "string" ? (query.type as IndicatorType) : null;
  if (requestedType && !INDICATOR_TYPES.includes(requestedType)) {
    throw createError({ statusCode: 400, statusMessage: `type must be one of: ${INDICATOR_TYPES.join(", ")}` });
  }
  const format = query.format === "plain" ? "plain" : "json";

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("cyber_incidents")
    .select("id, title, severity, entities, created_at")
    .in("severity", ["Critical", "High"])
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    throw createError({ statusCode: 502, statusMessage: `Could not read incidents: ${error.message}` });
  }

  const entries: BlocklistEntry[] = [];
  const seen = new Set<string>();

  for (const row of data ?? []) {
    const byType = (row.entities as { byType?: Record<string, string[]> } | null)?.byType;
    if (!byType) continue;
    for (const type of INDICATOR_TYPES) {
      if (requestedType && type !== requestedType) continue;
      for (const value of byType[type] ?? []) {
        const key = `${type}:${value.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        entries.push({
          type,
          value,
          incident_id: row.id,
          incident_title: row.title,
          severity: row.severity,
          detected_at: row.created_at,
        });
      }
    }
  }

  if (format === "plain") {
    setResponseHeader(event, "content-type", "text/plain; charset=utf-8");
    return entries.map((e) => e.value).join("\n") + (entries.length ? "\n" : "");
  }

  setResponseHeader(event, "content-type", "application/json; charset=utf-8");
  const indicators: Record<IndicatorType, string[]> = { ip: [], domain: [], hash: [], url: [] };
  for (const e of entries) indicators[e.type].push(e.value);

  return {
    format: "cyberinfo-blocklist-v1",
    generated_at: new Date().toISOString(),
    source: "CyberInfo AI/NLP entity extraction — Critical & High severity incidents",
    total_indicators: entries.length,
    indicators,
    entries,
  };
});
