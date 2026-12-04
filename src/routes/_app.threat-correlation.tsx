import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Activity,
  Link2,
  TrendingUp,
  ChevronRight,
  Clock,
  ExternalLink,
  Search,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getFeedsFn, getCorrelationsFn } from "@/lib/incident-functions";
import { SeverityBadge } from "@/components/severity-badge";
import { queryOptions } from "@tanstack/react-query";
import { RequirePermission } from "@/components/require-permission";
import { TiltCard } from "@/components/effects/tilt-card";

const feedsQuery = queryOptions({
  queryKey: ["feeds"],
  queryFn: () => getFeedsFn(),
});

const correlationsQuery = queryOptions({
  queryKey: ["correlations"],
  queryFn: () => getCorrelationsFn(),
});

export const Route = createFileRoute("/_app/threat-correlation")({
  component: () => (
    <RequirePermission permission="correlation.view">
      <ThreatCorrelationPage />
    </RequirePermission>
  ),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(feedsQuery);
    await context.queryClient.ensureQueryData(correlationsQuery);
  },
  head: () => ({
    meta: [
      { title: "Threat Correlation — CyberInfo" },
      { name: "description", content: "Threat correlation dashboard with live CISA KEV and CVE feeds." },
    ],
  }),
});

function ThreatCorrelationPage() {
  const feeds = useSuspenseQuery(feedsQuery);
  const correlations = useSuspenseQuery(correlationsQuery);
  const navigate = useNavigate();

  const [feedSearch, setFeedSearch] = useState("");
  const [feedSource, setFeedSource] = useState<"All" | "KEV" | "CVE" | "Ransomware">("All");
  const [visibleCount, setVisibleCount] = useState(25);
  const [corrSearch, setCorrSearch] = useState("");
  const [corrSeverity, setCorrSeverity] = useState("All");
  const [minConfidence, setMinConfidence] = useState(0);

  const filteredFeeds = useMemo(() => {
    const q = feedSearch.trim().toLowerCase();
    return feeds.data.filter((f) => {
      const matchesQuery =
        !q ||
        f.title.toLowerCase().includes(q) ||
        f.source.toLowerCase().includes(q) ||
        (f.cve ?? "").toLowerCase().includes(q) ||
        (f.product ?? "").toLowerCase().includes(q) ||
        (f.description ?? "").toLowerCase().includes(q);
      const matchesSource =
        feedSource === "All" ||
        (feedSource === "KEV" && f.isKev) ||
        (feedSource === "CVE" && !f.isKev) ||
        (feedSource === "Ransomware" && (f.ransomware ?? "").toLowerCase() === "known");
      return matchesQuery && matchesSource;
    });
  }, [feeds.data, feedSearch, feedSource]);

  const filteredCorrelations = useMemo(() => {
    const q = corrSearch.trim().toLowerCase();
    return correlations.data.filter((c) => {
      const matchesQuery =
        !q ||
        c.matchedIncident.toLowerCase().includes(q) ||
        c.threatSource.toLowerCase().includes(q) ||
        c.mitreTactic.toLowerCase().includes(q) ||
        c.mitreTacticId.toLowerCase().includes(q) ||
        c.incidentId.toLowerCase().includes(q);
      const matchesSeverity = corrSeverity === "All" || c.severity === corrSeverity;
      return matchesQuery && matchesSeverity && c.confidence >= minConfidence;
    });
  }, [correlations.data, corrSearch, corrSeverity, minConfidence]);

  const visibleFeeds = filteredFeeds.slice(0, visibleCount);

  const tacticCoverage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of correlations.data) {
      counts.set(c.mitreTactic, (counts.get(c.mitreTactic) ?? 0) + 1);
    }
    const total = correlations.data.length || 1;
    return [...counts.entries()]
      .map(([tactic, count]) => ({ tactic, percent: Math.round((count / total) * 100) }))
      .sort((a, b) => b.percent - a.percent)
      .slice(0, 5);
  }, [correlations.data]);


  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Threat Correlation
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Correlate live threat intelligence with incidents and MITRE ATT&CK tactics.
          </p>
        </div>
      </div>

      {/* Top summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Active Feeds"
          value={feeds.data.length}
          icon={Activity}
          trend="CISA KEV + live CVE.org sync"
          trendUp={undefined}
        />
        <MetricCard
          label="High Confidence Correlations"
          value={correlations.data.filter((c) => c.confidence >= 90).length}
          icon={Link2}
          trend="Derived from your incidents' MITRE mapping"
          trendUp={undefined}
        />
        <MetricCard
          label="CISA KEVs Due"
          value={feeds.data.filter((f) => f.isKev).length}
          icon={AlertTriangle}
          trend="Official CISA KEV catalog"
          trendUp={undefined}
        />
        <MetricCard
          label="CVEs with References"
          value={feeds.data.filter((f) => f.cve).length}
          icon={TrendingUp}
          trend="Across all live feed entries"
          trendUp={undefined}
        />
      </div>

      {/* Two column layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Live feeds */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Live Threat Feeds</h2>
              <p className="text-xs text-muted-foreground">
                Showing {visibleFeeds.length} of {filteredFeeds.length} matching entries
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["All", "KEV", "CVE", "Ransomware"] as const).map((opt) => (
                <button
                  key={opt}
                  onClick={() => {
                    setFeedSource(opt);
                    setVisibleCount(25);
                  }}
                  className={cn(
                    "rounded-md border px-3 py-1 text-xs font-medium transition-colors",
                    feedSource === opt
                      ? "border-cyan/50 bg-cyan/10 text-cyan"
                      : "border-border bg-card text-foreground hover:bg-secondary"
                  )}
                >
                  {opt === "KEV" ? "CISA KEV" : opt}
                </button>
              ))}
            </div>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={feedSearch}
              onChange={(e) => {
                setFeedSearch(e.target.value);
                setVisibleCount(25);
              }}
              placeholder="Search feeds by CVE, vendor, product, or keyword..."
              className="w-full rounded-lg border border-input bg-secondary px-9 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
            />
            {feedSearch && (
              <button
                onClick={() => setFeedSearch("")}
                aria-label="Clear feed search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-secondary/50 text-left">
                  <tr>
                    <th className="px-4 py-3 font-medium text-muted-foreground">Source</th>
                    <th className="px-4 py-3 font-medium text-muted-foreground">Threat Title</th>
                    <th className="px-4 py-3 font-medium text-muted-foreground">CVE</th>
                    <th className="px-4 py-3 font-medium text-muted-foreground">Due Date</th>
                    <th className="px-4 py-3 font-medium text-muted-foreground">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {visibleFeeds.map((feed) => (
                    <tr key={feed.id} className="hover:bg-secondary/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {feed.isKev ? (
                            <span className="rounded bg-critical/10 px-1.5 py-0.5 text-xs font-medium text-critical">
                              KEV
                            </span>
                          ) : (
                            <span className="rounded bg-info/10 px-1.5 py-0.5 text-xs font-medium text-info">
                              CVE
                            </span>
                          )}
                          <span className="text-foreground">{feed.source}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="max-w-xs truncate text-foreground" title={feed.title}>
                          {feed.title}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{feed.cve || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <Clock className="h-3.5 w-3.5" />
                          {feed.due}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={feed.url ?? (feed.cve ? `https://www.cve.org/CVERecord?id=${feed.cve}` : undefined)}
                          target="_blank"
                          rel="noreferrer noopener"
                          className={cn(
                            "inline-flex items-center gap-1 text-xs font-medium",
                            feed.url || feed.cve ? "text-cyan hover:underline" : "pointer-events-none text-muted-foreground/40",
                          )}
                        >
                          View <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                  {filteredFeeds.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-sm text-muted-foreground">
                        No feed entries match your search or filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {visibleCount < filteredFeeds.length && (
              <div className="border-t border-border/40 p-3 text-center">
                <button
                  onClick={() => setVisibleCount((c) => c + 25)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  Load more ({filteredFeeds.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Correlations */}
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Correlation Matches</h2>
            <p className="text-xs text-muted-foreground">
              {filteredCorrelations.length} of {correlations.data.length} matches
            </p>
          </div>
          <div className="space-y-2 rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={corrSearch}
                onChange={(e) => setCorrSearch(e.target.value)}
                placeholder="Search correlations..."
                className="w-full rounded-lg border border-input bg-secondary px-9 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={corrSeverity}
                onChange={(e) => setCorrSeverity(e.target.value)}
                className="h-8 flex-1 rounded-lg border border-input bg-secondary px-2 text-xs text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {["All", "Critical", "High", "Medium", "Low", "Info"].map((s) => (
                  <option key={s} value={s}>
                    {s === "All" ? "All severities" : s}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                Min conf.
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(Number(e.target.value))}
                  className="w-20 accent-cyan"
                />
                <span className="w-8 text-foreground">{minConfidence}%</span>
              </label>
            </div>
          </div>
          <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-1">
            <div className="space-y-1">
              {filteredCorrelations.map((corr) => (

                <div
                  key={corr.id}
                  onClick={() => navigate({ to: `/incidents`, search: { id: corr.incidentId } })}
                  className="group cursor-pointer rounded-lg p-3 transition-colors hover:bg-secondary/50"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-cyan">{corr.threatSource}</span>
                        <SeverityBadge severity={corr.severity} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-foreground group-hover:text-cyan">
                        {corr.matchedIncident}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {corr.mitreTacticId} — {corr.mitreTactic}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-foreground">{corr.confidence}%</div>
                      <div className="text-xs text-muted-foreground">Confidence</div>
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan to-teal"
                      style={{ width: `${corr.confidence}%` }}
                    />
                  </div>
                </div>
              ))}
              {filteredCorrelations.length === 0 && (
                <p className="p-4 text-center text-sm text-muted-foreground">
                  No correlations match the current filters.
                </p>
              )}

            </div>
          </div>

          <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-4">
            <h3 className="text-sm font-semibold text-foreground">MITRE ATT&CK Coverage</h3>
            <p className="text-xs text-muted-foreground">Share of your incidents' correlation matches per tactic</p>
            <div className="mt-3 space-y-2">
              {tacticCoverage.map((item) => (
                <div key={item.tactic}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{item.tactic}</span>
                    <span className="text-foreground">{item.percent}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-cyan"
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>
                </div>
              ))}
              {tacticCoverage.length === 0 && (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No MITRE techniques mapped yet — analyze an incident to populate this.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  icon: Icon,
  trend,
  trendUp,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  trend: string;
  trendUp: boolean | undefined;
}) {
  return (
    <TiltCard maxTilt={5}>
      <div className="p-4">
      <div className="flex items-start justify-between">
        <div className="icon-orbit rounded-lg bg-cyan/10 p-2">
          <Icon className="h-5 w-5 text-cyan" />
        </div>
        <div className="text-right">
          <div className="text-2xl font-semibold text-foreground">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs">
        <span
          className={
            trendUp === true
              ? "text-emerald-500"
              : trendUp === false
              ? "text-critical"
              : "text-muted-foreground"
          }
        >
          {trend}
        </span>
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
      </div>
      </div>
    </TiltCard>
  );
}
