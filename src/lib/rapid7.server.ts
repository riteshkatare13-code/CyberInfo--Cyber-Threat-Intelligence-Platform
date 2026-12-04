// Server-only access to the Rapid7 "Vulnerabilities and Exploits" blog
// archive: a curated seed set (src/data/rapid7_blogs.json) merged with any
// posts pulled live from https://blog.rapid7.com/rss/ by the external feed
// sync job (see external-feeds.server.ts), which are persisted in the
// rapid7_posts Supabase table.
import posts from "@/data/rapid7_blogs.json";

export interface Rapid7Post {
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
  severity: string;
  tags: string[];
}

export interface Rapid7Query {
  search: string;
  severity: string | null;
  tag: string | null;
  page: number;
  pageSize: number;
}

export interface Rapid7Page {
  rows: Rapid7Post[];
  total: number;
  page: number;
  pageSize: number;
  tags: string[];
  stats: { total: number; critical: number; high: number; withCve: number; exploited: number };
}

const ALL = posts as Rapid7Post[];

let liveCache: { posts: Rapid7Post[]; fetchedAt: number } | null = null;
const LIVE_CACHE_TTL_MS = 60_000;

/** Live posts synced from Rapid7's RSS feed, cached briefly to avoid hammering Supabase. */
async function liveRapid7Posts(): Promise<Rapid7Post[]> {
  if (liveCache && Date.now() - liveCache.fetchedAt < LIVE_CACHE_TTL_MS) {
    return liveCache.posts;
  }
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("rapid7_posts")
      .select("*")
      .order("published", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    const rows: Rapid7Post[] = (data ?? []).map((row) => ({
      slug: row.slug,
      url: row.url,
      title: row.title,
      summary: row.summary,
      technical: row.technical,
      mitigation: row.mitigation,
      published: row.published,
      author: row.author,
      cves: (row.cves as unknown as string[]) ?? [],
      cvss: row.cvss,
      severity: row.severity,
      tags: (row.tags as unknown as string[]) ?? [],
    }));
    liveCache = { posts: rows, fetchedAt: Date.now() };
    return rows;
  } catch {
    // Supabase not reachable / table not migrated yet — fall back to the seed archive only.
    return [];
  }
}

/** Merges the curated seed archive with any live-synced posts, de-duplicated by slug. */
async function mergedPosts(): Promise<Rapid7Post[]> {
  const live = await liveRapid7Posts();
  if (live.length === 0) return ALL;
  const bySlug = new Map(ALL.map((p) => [p.slug, p]));
  for (const post of live) bySlug.set(post.slug, post); // live data wins on conflict
  return [...bySlug.values()].sort(
    (a, b) => new Date(b.published).getTime() - new Date(a.published).getTime(),
  );
}

const TAGS = Array.from(new Set(ALL.flatMap((p) => p.tags))).sort();

function computeStats(list: Rapid7Post[]) {
  return {
    total: list.length,
    critical: list.filter((p) => p.severity === "Critical").length,
    high: list.filter((p) => p.severity === "High").length,
    withCve: list.filter((p) => p.cves.length > 0).length,
    exploited: list.filter((p) => p.tags.includes("Exploited in the Wild")).length,
  };
}

/** Full archive (seed + live-synced) for cross-source correlation. */
export async function allRapid7Posts(): Promise<Rapid7Post[]> {
  return mergedPosts();
}

export async function queryRapid7Posts(input: Rapid7Query): Promise<Rapid7Page> {
  const all = await mergedPosts();
  const tags = Array.from(new Set([...TAGS, ...all.flatMap((p) => p.tags)])).sort();
  const q = input.search.trim().toLowerCase();
  const filtered = all.filter((p) => {
    if (input.severity && p.severity !== input.severity) return false;
    if (input.tag && !p.tags.includes(input.tag)) return false;
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.mitigation.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q) ||
      p.cves.some((c) => c.toLowerCase().includes(q.replace(/\s+/g, "")))
    );
  });

  const from = input.page * input.pageSize;
  return {
    rows: filtered.slice(from, from + input.pageSize),
    total: filtered.length,
    page: input.page,
    pageSize: input.pageSize,
    tags,
    stats: computeStats(all),
  };
}
