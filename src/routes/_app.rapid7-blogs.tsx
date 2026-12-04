import { createFileRoute } from "@tanstack/react-router";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { useState } from "react";
import {
  Newspaper,
  Search,
  ShieldCheck,
  ExternalLink,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Flame,
  Bug,
  X,
} from "lucide-react";
import { listRapid7PostsFn } from "@/lib/rapid7-functions";
import { cn } from "@/lib/utils";
import { SyncFeedsButton } from "@/components/sync-feeds-button";
import { TiltCard } from "@/components/effects/tilt-card";

export const Route = createFileRoute("/_app/rapid7-blogs")({
  component: Rapid7BlogsPage,
  head: () => ({
    meta: [
      { title: "Rapid7 Vulnerability Blogs & Mitigations | CyberInfo SOC" },
      {
        name: "description",
        content:
          "Browse Rapid7 Vulnerabilities and Exploits research with per-post vulnerability detail, CVE references and mitigation strategy guidance inside CyberInfo SOC.",
      },
      { property: "og:title", content: "Rapid7 Vulnerability Blogs & Mitigations | CyberInfo SOC" },
      {
        property: "og:description",
        content: "Rapid7 emergent threat research with vulnerability analysis and mitigation strategies.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

const SEVERITIES = ["Critical", "High", "Medium", "Info"] as const;
const PAGE_SIZE = 12;
type Severity = (typeof SEVERITIES)[number];

function severityClass(severity: string) {
  switch (severity) {
    case "Critical":
      return "bg-critical/15 text-critical border-critical/30";
    case "High":
      return "bg-high/15 text-high border-high/30";
    case "Medium":
      return "bg-medium/15 text-medium border-medium/30";
    default:
      return "bg-secondary text-muted-foreground border-border";
  }
}

function Rapid7BlogsPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);

  const filters = { search, severity, tag, page, pageSize: PAGE_SIZE };
  const list = useQuery({
    queryKey: ["rapid7", filters],
    queryFn: () => listRapid7PostsFn({ data: filters }),
    placeholderData: keepPreviousData,
  });

  const rows = list.data?.rows ?? [];
  const total = list.data?.total ?? 0;
  const stats = list.data?.stats;
  const tags = list.data?.tags ?? [];
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = !!search || !!severity || !!tag;

  const reset = () => {
    setSearchInput("");
    setSearch("");
    setSeverity(null);
    setTag(null);
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
            <Newspaper className="h-6 w-6 text-cyan" />
            Rapid7 Vulnerability Blogs
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Rapid7 “Vulnerabilities and Exploits” research, each entry paired with the vulnerability detail and the
            recommended mitigation strategy for SOC action.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SyncFeedsButton compact />
          <a
            href="https://www.rapid7.com/blog/?blog_category=Vulnerabilities+and+Exploits"
            target="_blank"
            rel="noreferrer noopener"
            className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:text-cyan"
          >
            rapid7.com/blog
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            ["Advisories", stats?.total, "text-cyan", null],
            ["Critical", stats?.critical, "text-critical", "Critical"],
            ["High", stats?.high, "text-high", "High"],
            ["Exploited in the wild", stats?.exploited, "text-medium", null],
          ] as const
        ).map(([label, value, color, sev]) => (
          <TiltCard
            key={label}
            maxTilt={sev ? 5 : 3}
            innerClassName={sev && severity === sev ? "border-cyan/60 ring-1 ring-cyan/30" : undefined}
          >
            <button
              onClick={() => {
                if (!sev) return;
                setSeverity(severity === sev ? null : (sev as Severity));
                setPage(0);
              }}
              className={cn("w-full p-4 text-left", !sev && "cursor-default")}
            >
              <p className="text-xs uppercase tracking-wider text-muted-foreground">{label}</p>
              <p className={cn("mt-2 text-xl font-semibold", color)}>{list.isLoading ? "…" : (value ?? 0)}</p>
            </button>
          </TiltCard>
        ))}
      </div>

      <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form
            className="relative flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(searchInput);
              setPage(0);
            }}
          >
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search Rapid7 research by product, CVE ID, keyword or author…"
              className="h-10 w-full rounded-lg border border-input bg-secondary pl-9 pr-24 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md bg-cyan/15 px-3 py-1.5 text-xs font-medium text-cyan hover:bg-cyan/25"
            >
              Search
            </button>
          </form>
          {hasFilters && (
            <button
              onClick={reset}
              className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {tags.map((t) => (
            <button
              key={t}
              onClick={() => {
                setTag(tag === t ? null : t);
                setPage(0);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs transition-colors",
                tag === t
                  ? "border-cyan/60 bg-cyan/15 text-cyan"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted-foreground">
          {list.isFetching ? "Loading Rapid7 research…" : `${total} matching posts`}
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {list.isLoading &&
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25" />
          ))}

        {!list.isLoading && rows.length === 0 && (
          <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-12 text-center text-muted-foreground xl:col-span-2">
            No Rapid7 posts match these filters.
          </div>
        )}

        {rows.map((post) => {
          const expanded = open === post.slug;
          return (
            <article
              key={post.slug}
              className="flex flex-col rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-5 transition-colors hover:border-cyan/40"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={cn("rounded-full border px-2 py-0.5 font-medium", severityClass(post.severity))}>
                  {post.severity}
                </span>
                {post.cvss != null && (
                  <span className="rounded-full border border-border px-2 py-0.5 text-muted-foreground">
                    CVSS {post.cvss}
                  </span>
                )}
                {post.tags.slice(0, 3).map((t) => (
                  <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">
                    {t}
                  </span>
                ))}
                <span className="ml-auto text-muted-foreground">{post.published || "—"}</span>
              </div>

              <h2 className="mt-3 text-base font-semibold leading-snug text-foreground">{post.title}</h2>

              {post.cves.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {post.cves.map((cve) => (
                    <span key={cve} className="rounded bg-cyan/10 px-1.5 py-0.5 font-mono text-[11px] text-cyan">
                      {cve}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 space-y-1">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  <Bug className="h-3.5 w-3.5" /> Vulnerability
                </p>
                <p className={cn("text-sm text-muted-foreground", expanded ? "" : "line-clamp-3")}>{post.summary}</p>
              </div>

              {expanded && post.technical && (
                <div className="mt-3 space-y-1">
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    <Flame className="h-3.5 w-3.5" /> Technical analysis
                  </p>
                  <p className="text-sm text-muted-foreground">{post.technical}</p>
                </div>
              )}

              {post.mitigation && (
                <div className="mt-3 rounded-lg border border-low/25 bg-low/5 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-low">
                    <ShieldCheck className="h-3.5 w-3.5" /> Mitigation strategy
                  </p>
                  <p className={cn("mt-1 text-sm text-muted-foreground", expanded ? "" : "line-clamp-3")}>
                    {post.mitigation}
                  </p>
                </div>
              )}

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/50 pt-3 text-xs">
                <span className="text-muted-foreground">By {post.author}</span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setOpen(expanded ? null : post.slug)}
                    className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                  >
                    {expanded ? "Show less" : "Read details"}
                    <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-180")} />
                  </button>
                  <a
                    href={post.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="flex items-center gap-1 text-cyan hover:underline"
                  >
                    Full post
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 px-4 py-3 text-sm">
        <span className="text-muted-foreground">
          Page {page + 1} of {pageCount}
        </span>
        <div className="flex items-center gap-2">
          <button
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Previous
          </button>
          <button
            disabled={page + 1 >= pageCount}
            onClick={() => setPage((p) => p + 1)}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Source: Rapid7 Blog — Vulnerabilities and Exploits category. Summaries and mitigation guidance are excerpted
        from the original Rapid7 research posts.
      </p>
    </div>
  );
}
