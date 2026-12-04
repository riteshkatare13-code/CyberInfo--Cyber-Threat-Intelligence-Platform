// Server-only data access for the public CVE catalogue (1999 - present).
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type CveRecord = Database["public"]["Tables"]["cve_records"]["Row"];

export interface CveQuery {
  search: string;
  year: number | null;
  severity: string | null;
  minCvss: number | null;
  page: number;
  pageSize: number;
}

export interface CvePage {
  rows: CveRecord[];
  total: number;
  page: number;
  pageSize: number;
}

function publicClient() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(process.env.SUPABASE_URL!, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

export async function dbQueryCves(input: CveQuery): Promise<CvePage> {
  const from = input.page * input.pageSize;
  const to = from + input.pageSize - 1;

  let query = publicClient()
    .from("cve_records")
    .select("*", { count: "exact" })
    .order("published", { ascending: false, nullsFirst: false })
    .range(from, to);

  const term = input.search.trim();
  if (term) {
    const like = `%${term.replace(/[%,()]/g, " ")}%`;
    query = /^cve-/i.test(term)
      ? query.ilike("cve_id", like)
      : query.or(`cve_id.ilike.${like},title.ilike.${like},description.ilike.${like},vendor.ilike.${like},product.ilike.${like}`);
  }
  if (input.year) query = query.eq("year", input.year);
  if (input.severity) query = query.eq("severity", input.severity);
  if (input.minCvss != null) query = query.gte("cvss", input.minCvss);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);
  return { rows: data ?? [], total: count ?? 0, page: input.page, pageSize: input.pageSize };
}

export async function dbCveStats() {
  const client = publicClient();
  const severities = ["Critical", "High", "Medium", "Low"] as const;

  const [totalRes, ...sevRes] = await Promise.all([
    client.from("cve_records").select("cve_id", { count: "exact", head: true }),
    ...severities.map((s) =>
      client.from("cve_records").select("cve_id", { count: "exact", head: true }).eq("severity", s),
    ),
  ]);

  const counts: Record<string, number> = {};
  severities.forEach((s, i) => {
    counts[s] = sevRes[i]?.count ?? 0;
  });

  return {
    total: totalRes.count ?? 0,
    critical: counts["Critical"] ?? 0,
    high: counts["High"] ?? 0,
    medium: counts["Medium"] ?? 0,
    low: counts["Low"] ?? 0,
  };
}
