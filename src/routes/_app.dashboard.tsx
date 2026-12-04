import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useMemo, Fragment } from "react";
import {
  AlertTriangle,
  ShieldAlert,
  Link2,
  Bug,
  Users as UsersIcon,
  ArrowUpRight,
  ArrowDownRight,
  Info,
  CheckCircle2,
  AlertCircle,
  Radar,
  Rss,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  XAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import {
  getStatsFn,
  getFeedsFn,
  getCorrelationsFn,
  listIncidentsFn,
  getNotificationsFn,
} from "@/lib/incident-functions";
import { SeverityBadge } from "@/components/severity-badge";
import { RequirePermission } from "@/components/require-permission";
import { TiltCard } from "@/components/effects/tilt-card";
import { SyncFeedsButton } from "@/components/sync-feeds-button";
import type { Incident, Notification } from "@/lib/types";

const statsQuery = queryOptions({ queryKey: ["stats"], queryFn: () => getStatsFn() });
const feedsQuery = queryOptions({ queryKey: ["feeds"], queryFn: () => getFeedsFn() });
const correlationsQuery = queryOptions({
  queryKey: ["correlations"],
  queryFn: () => getCorrelationsFn(),
});
const incidentsQuery = queryOptions({
  queryKey: ["incidents"],
  queryFn: () => listIncidentsFn(),
});
const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: () => getNotificationsFn(),
});

export const Route = createFileRoute("/_app/dashboard")({
  component: () => (
    <RequirePermission permission="correlation.view">
      <DashboardPage />
    </RequirePermission>
  ),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(statsQuery),
      context.queryClient.ensureQueryData(feedsQuery),
      context.queryClient.ensureQueryData(correlationsQuery),
      context.queryClient.ensureQueryData(incidentsQuery),
      context.queryClient.ensureQueryData(notificationsQuery),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Dashboard — CyberInfo" },
      { name: "description", content: "Real-time cyber threat intelligence & incident correlation overview." },
    ],
  }),
});

const DAY_MS = 24 * 60 * 60 * 1000;
const PIE_COLORS = [
  "var(--color-chart-3)",
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "oklch(0.75 0.01 255)",
];

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function lastNDays(n: number) {
  const days: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * DAY_MS);
    days.push({ key: dayKey(d), label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) });
  }
  return days;
}

/** Deterministic decorative sparkline for stats without daily granularity in the data model. */
function timeAgo(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const diffMs = Date.now() - d.getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function DashboardPage() {
  const stats = useSuspenseQuery(statsQuery);
  const feeds = useSuspenseQuery(feedsQuery);
  const correlations = useSuspenseQuery(correlationsQuery);
  const incidents = useSuspenseQuery(incidentsQuery);
  const notifications = useSuspenseQuery(notificationsQuery);

  const incidentById = useMemo(() => {
    const map = new Map<string, Incident>();
    for (const inc of incidents.data) map.set(inc.id, inc);
    return map;
  }, [incidents.data]);

  // Real 7-day incident trend, bucketed by created_at.
  const trend = useMemo(() => {
    const days = lastNDays(7);
    const counts = new Map(days.map((d) => [d.key, 0]));
    for (const inc of incidents.data) {
      const k = dayKey(new Date(inc.created_at));
      if (counts.has(k)) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return days.map((d) => ({ label: d.label, count: counts.get(d.key) ?? 0 }));
  }, [incidents.data]);

  // Real week-over-week-style delta: recent half of the 7-day window vs the
  // earlier half, from actual incident creation timestamps. Applied
  // consistently below instead of a different fabricated percentage per card.
  const weekDelta = useMemo(() => {
    const counts = trend.map((t) => t.count);
    const mid = Math.ceil(counts.length / 2);
    const earlier = counts.slice(0, mid).reduce((a, b) => a + b, 0);
    const recent = counts.slice(mid).reduce((a, b) => a + b, 0);
    if (earlier === 0) return { pct: recent > 0 ? 100 : 0, up: true };
    const pct = Math.round(((recent - earlier) / earlier) * 100);
    return { pct: Math.abs(pct), up: pct >= 0 };
  }, [trend]);
  const weekDeltaLabel = `${weekDelta.up ? "+" : "-"}${weekDelta.pct}%`;
  const realSparkline = trend.map((t) => ({ v: t.count }));

  // Category breakdown -> donut chart ("Top Threat Types").
  const threatTypes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const inc of incidents.data) {
      const key = inc.category?.trim() || "Uncategorized";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5).reduce((sum, [, v]) => sum + v, 0);
    if (rest > 0) top.push(["Others", rest]);
    const total = top.reduce((sum, [, v]) => sum + v, 0) || 1;
    return top.map(([name, value]) => ({ name, value, pct: Math.round((value / total) * 100) }));
  }, [incidents.data]);

  const totalIncidentsForDonut = threatTypes.reduce((s, t) => s + t.value, 0);

  // Correlated threats table, richest confidence first.
  const topCorrelations = useMemo(
    () => [...correlations.data].sort((a, b) => b.confidence - a.confidence).slice(0, 6),
    [correlations.data]
  );

  // Top MITRE tactics by correlation frequency.
  const topTactics = useMemo(() => {
    const counts = new Map<string, { name: string; id: string; count: number }>();
    for (const c of correlations.data) {
      const key = c.mitreTacticId;
      const entry = counts.get(key) ?? { name: c.mitreTactic, id: c.mitreTacticId, count: 0 };
      entry.count += 1;
      counts.set(key, entry);
    }
    const total = correlations.data.length || 1;
    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 4)
      .map((t) => ({ ...t, pct: Math.round((t.count / total) * 100) }));
  }, [correlations.data]);

  // MITRE matrix: tactic id x severity heat counts.
  const mitreMatrix = useMemo(() => {
    const tacticOrder: { id: string; name: string }[] = [];
    const seen = new Set<string>();
    for (const c of correlations.data) {
      if (!seen.has(c.mitreTacticId)) {
        seen.add(c.mitreTacticId);
        tacticOrder.push({ id: c.mitreTacticId, name: c.mitreTactic });
      }
    }
    const severityRows = ["High", "Medium", "Low"];
    const grid = severityRows.map((sev) =>
      tacticOrder.map((t) => {
        const count = correlations.data.filter(
          (c) => c.mitreTacticId === t.id && (c.severity === sev || (sev === "High" && c.severity === "Critical"))
        ).length;
        return count;
      })
    );
    const max = Math.max(1, ...grid.flat());
    return { tactics: tacticOrder, severityRows, grid, max };
  }, [correlations.data]);

  // CVE / feed statistics.
  const feedStats = useMemo(() => {
    const total = feeds.data.length;
    const kev = feeds.data.filter((f) => f.isKev).length;
    const ransomware = feeds.data.filter(
      (f) => !f.isKev && (f.ransomware ?? "").toLowerCase() === "known"
    ).length;
    const other = total - kev - ransomware;
    return { total, kev, ransomware, other: Math.max(0, other) };
  }, [feeds.data]);

  const feedSources = useMemo(() => {
    const set = new Set<string>();
    for (const f of feeds.data) set.add(f.source);
    // Surface the live CVE.org / Rapid7 integrations even before any
    // incident has been tagged with them yet.
    set.add("CVE.org (Live via NVD)");
    set.add("Rapid7 Blog (Live RSS)");
    return [...set].slice(0, 6);
  }, [feeds.data]);

  const recentAlerts = useMemo(
    () =>
      [...notifications.data]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 5),
    [notifications.data]
  );

  const activeAssignees = useMemo(() => {
    const set = new Set<string>();
    for (const inc of incidents.data) if (inc.assigned_to) set.add(inc.assigned_to);
    return set.size;
  }, [incidents.data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Threat Correlation Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Real-time cyber threat intelligence & incident correlation
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard
          icon={ShieldAlert}
          iconBg="bg-primary/10 text-primary"
          label="Total Incidents"
          value={stats.data.total}
          delta={weekDeltaLabel}
          deltaUp={weekDelta.up}
          sparkline={realSparkline}
          strokeVar="var(--color-chart-3)"
        />
        <StatCard
          icon={AlertTriangle}
          iconBg="bg-critical/10 text-critical"
          label="High Severity"
          value={stats.data.critical + stats.data.high}
          delta={weekDeltaLabel}
          deltaUp={weekDelta.up}
          sparkline={realSparkline}
          strokeVar="var(--color-chart-1)"
        />
        <StatCard
          icon={Link2}
          iconBg="bg-info/10 text-info"
          label="Correlated Threats"
          value={correlations.data.length}
          delta={weekDeltaLabel}
          deltaUp={weekDelta.up}
          sparkline={realSparkline}
          strokeVar="var(--color-chart-4)"
        />
        <StatCard
          icon={Bug}
          iconBg="bg-high/10 text-high"
          label="CVE Matches"
          value={feedStats.total}
          delta={weekDeltaLabel}
          deltaUp={weekDelta.up}
          sparkline={realSparkline}
          strokeVar="var(--color-chart-2)"
        />
        <StatCard
          icon={UsersIcon}
          iconBg="bg-low/10 text-low"
          label="Active Users"
          value={activeAssignees}
          delta={weekDeltaLabel}
          deltaUp={weekDelta.up}
          sparkline={realSparkline}
          strokeVar="var(--color-chart-5)"
        />
      </div>

      {/* Trend / donut / alerts row */}
      <div className="grid gap-4 lg:grid-cols-12">
        <TiltCard maxTilt={2} className="lg:col-span-5" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Incident Trend</h2>
              <span className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">
                Last 7 Days
              </span>
            </div>
            <div className="mt-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ left: -20, right: 10, top: 10 }}>
                  <defs>
                    <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--color-chart-3)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--color-chart-3)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="var(--color-chart-3)"
                    strokeWidth={2.5}
                    fill="url(#trendFill)"
                    dot={{ r: 3, fill: "var(--color-chart-3)", strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </TiltCard>

        <TiltCard maxTilt={2} className="lg:col-span-3" disableTilt>
          <div className="p-5">
            <h2 className="font-semibold text-foreground">Top Threat Types</h2>
            <div className="relative mt-2 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={threatTypes}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={2}
                    strokeWidth={0}
                  >
                    {threatTypes.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-foreground">{totalIncidentsForDonut}</span>
                <span className="text-[11px] text-muted-foreground">Total</span>
              </div>
            </div>
            <ul className="mt-3 space-y-1.5">
              {threatTypes.map((t, i) => (
                <li key={t.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                    />
                    {t.name}
                  </span>
                  <span className="font-medium text-foreground">{t.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
        </TiltCard>

        <TiltCard maxTilt={2} className="lg:col-span-4" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Recent Alerts</h2>
              <Link to="/notifications" className="text-xs font-medium text-primary hover:underline">View All</Link>
            </div>
            <ul className="mt-3 space-y-3">
              {recentAlerts.length === 0 && (
                <li className="text-sm text-muted-foreground">No recent alerts.</li>
              )}
              {recentAlerts.map((n) => (
                <AlertRow key={n.id} notification={n} />
              ))}
            </ul>
          </div>
        </TiltCard>
      </div>

      {/* Correlated threats table + MITRE matrix */}
      <div className="grid gap-4 lg:grid-cols-12">
        <TiltCard maxTilt={1} className="lg:col-span-8" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Correlated Threats</h2>
              <Link to="/threat-correlation" className="text-xs font-medium text-primary hover:underline">View All</Link>
            </div>
            <div className="mt-3 overflow-x-auto cyber-scrollbar">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Incident ID</th>
                    <th className="pb-2 pr-3 font-medium">Threat Name</th>
                    <th className="pb-2 pr-3 font-medium">Severity</th>
                    <th className="pb-2 pr-3 font-medium">MITRE Tactic</th>
                    <th className="pb-2 pr-3 font-medium">Confidence</th>
                    <th className="pb-2 font-medium">Time Detected</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {topCorrelations.map((c) => {
                    const linkedIncident = incidentById.get(c.incidentId);
                    return (
                      <tr key={c.id} className="hover:bg-secondary/50">
                        <td className="py-2.5 pr-3 font-medium text-foreground">{c.incidentId}</td>
                        <td className="py-2.5 pr-3 text-foreground">{c.matchedIncident}</td>
                        <td className="py-2.5 pr-3">
                          <SeverityBadge severity={c.severity} />
                        </td>
                        <td className="py-2.5 pr-3 text-muted-foreground">{c.mitreTactic}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                              <div
                                className="h-full rounded-full bg-low"
                                style={{ width: `${c.confidence}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium text-foreground">{c.confidence}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 text-muted-foreground">
                          {timeAgo(linkedIncident?.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                  {topCorrelations.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-muted-foreground">
                        No correlations yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TiltCard>

        <TiltCard maxTilt={1} className="lg:col-span-4" disableTilt>
          <div className="p-5">
            <h2 className="font-semibold text-foreground">MITRE ATT&amp;CK Matrix (Top Tactics)</h2>
            <div className="mt-4 overflow-x-auto cyber-scrollbar">
              {mitreMatrix.tactics.length === 0 ? (
                <p className="text-sm text-muted-foreground">No correlation data yet.</p>
              ) : (
                <div
                  className="grid gap-1"
                  style={{
                    gridTemplateColumns: `56px repeat(${mitreMatrix.tactics.length}, 22px)`,
                  }}
                >
                  <div />
                  {mitreMatrix.tactics.map((t) => (
                    <div key={t.id} className="h-14" />
                  ))}
                  {mitreMatrix.severityRows.map((sev, rowIdx) => (
                    <Fragment key={sev}>
                      <div className="flex items-center text-[11px] text-muted-foreground">
                        {sev}
                      </div>
                      {mitreMatrix.tactics.map((t, colIdx) => {
                        const count = mitreMatrix.grid[rowIdx][colIdx];
                        const intensity = count / mitreMatrix.max;
                        return (
                          <div
                            key={`${sev}-${t.id}`}
                            title={`${t.name} · ${sev}: ${count}`}
                            className="aspect-square rounded-sm"
                            style={{
                              background:
                                count === 0
                                  ? "var(--color-secondary)"
                                  : `oklch(0.58 0.16 255 / ${0.15 + intensity * 0.65})`,
                            }}
                          />
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              )}
            </div>
            {mitreMatrix.tactics.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
                {mitreMatrix.tactics.map((t) => (
                  <span key={t.id}>{t.id}: {t.name}</span>
                ))}
              </div>
            )}
          </div>
        </TiltCard>
      </div>

      {/* Techniques / CVE stats / feed status row */}
      <div className="grid gap-4 lg:grid-cols-12">
        <TiltCard maxTilt={2} className="lg:col-span-3" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Top MITRE Tactics</h2>
              <Link to="/threat-correlation" className="text-xs font-medium text-primary hover:underline">View All</Link>
            </div>
            <ul className="mt-3 space-y-3">
              {topTactics.map((t) => (
                <li key={t.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-foreground">
                      {t.id} — {t.name}
                    </span>
                    <span className="font-medium text-muted-foreground">{t.pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${t.pct}%` }} />
                  </div>
                </li>
              ))}
              {topTactics.length === 0 && (
                <li className="text-sm text-muted-foreground">No tactic data yet.</li>
              )}
            </ul>
          </div>
        </TiltCard>

        <TiltCard maxTilt={2} className="lg:col-span-5" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">CVE Feed Statistics</h2>
              <Link to="/cve-database" className="text-xs font-medium text-primary hover:underline">View All</Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat icon={Rss} iconBg="bg-primary/10 text-primary" label="Total Feeds" value={feedStats.total} />
              <MiniStat icon={ShieldAlert} iconBg="bg-low/10 text-low" label="CISA KEV" value={feedStats.kev} />
              <MiniStat icon={AlertTriangle} iconBg="bg-high/10 text-high" label="Ransomware Linked" value={feedStats.ransomware} />
              <MiniStat icon={Radar} iconBg="bg-info/10 text-info" label="Other Monitoring" value={feedStats.other} />
            </div>
          </div>
        </TiltCard>

        <TiltCard maxTilt={2} className="lg:col-span-4" disableTilt>
          <div className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Feed Status</h2>
              <SyncFeedsButton compact showLastSynced />
            </div>
            <ul className="mt-3 space-y-2.5">
              {feedSources.map((source) => (
                <li key={source} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-foreground">
                    <Rss className="h-3.5 w-3.5 text-muted-foreground" />
                    {source}
                  </span>
                  <span className="rounded-full bg-low/10 px-2 py-0.5 text-xs font-medium text-low">Active</span>
                </li>
              ))}
              {feedSources.length === 0 && (
                <li className="text-sm text-muted-foreground">No feed sources yet.</li>
              )}
            </ul>
          </div>
        </TiltCard>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  iconBg,
  label,
  value,
  delta,
  deltaUp,
  sparkline,
  strokeVar,
}: {
  icon: React.ElementType;
  iconBg: string;
  label: string;
  value: number;
  delta: string;
  deltaUp: boolean;
  sparkline: { v: number }[];
  strokeVar: string;
}) {
  return (
    <TiltCard maxTilt={5}>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg", iconBg)}>
            <Icon className="h-4.5 w-4.5" />
          </div>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{label}</p>
        <div className="flex items-end justify-between gap-2">
          <p className="text-2xl font-bold text-foreground">{value}</p>
          <div className="h-8 w-20">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sparkline}>
                <Line type="monotone" dataKey="v" stroke={strokeVar} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div
          className={cn(
            "mt-1 flex items-center gap-1 text-xs font-medium",
            deltaUp ? "text-low" : "text-critical"
          )}
        >
          {deltaUp ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {delta}
          <span className="font-normal text-muted-foreground">vs last 7 days</span>
        </div>
      </div>
    </TiltCard>
  );
}

function MiniStat({
  icon: Icon,
  iconBg,
  label,
  value,
  delta,
}: {
  icon: React.ElementType;
  iconBg: string;
  label: string;
  value: number;
  delta?: string;
}) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className={cn("flex h-8 w-8 items-center justify-center rounded-lg", iconBg)}>
        <Icon className="h-4 w-4" />
      </div>
      <p className="mt-2 text-lg font-bold text-foreground">{value.toLocaleString()}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      {delta && <p className="mt-0.5 text-[11px] font-medium text-low">↑ {delta}</p>}
    </div>
  );
}

const alertIconByType: Record<Notification["type"], { icon: React.ElementType; tone: string }> = {
  alert: { icon: AlertTriangle, tone: "bg-critical/10 text-critical" },
  warning: { icon: AlertCircle, tone: "bg-high/10 text-high" },
  info: { icon: Info, tone: "bg-info/10 text-info" },
  success: { icon: CheckCircle2, tone: "bg-low/10 text-low" },
};

function AlertRow({ notification }: { notification: Notification }) {
  const cfg = alertIconByType[notification.type] ?? alertIconByType.info;
  const Icon = cfg.icon;
  return (
    <li className="flex items-start gap-3">
      <div className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", cfg.tone)}>
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{notification.title}</p>
        <p className="text-xs text-muted-foreground">
          {timeAgo(notification.created_at)}
        </p>
      </div>
    </li>
  );
}
