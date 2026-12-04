import { createFileRoute } from "@tanstack/react-router";
import { FileText, Download, Calendar, Loader2, FileJson, Table2, Printer, Check } from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import {
  listIncidentsFn,
  getStatsFn,
  getFeedsFn,
  getCorrelationsFn,
} from "@/lib/incident-functions";
import type { Incident, FeedEntry, Correlation } from "@/lib/types";
import { RequirePermission } from "@/components/require-permission";

export const Route = createFileRoute("/_app/reports")({
  component: () => (
    <RequirePermission permission="reports.view">
      <ReportsPage />
    </RequirePermission>
  ),
  head: () => ({
    meta: [
      { title: "Reports — CyberInfo" },
      { name: "description", content: "Generate and export SOC incident and threat intelligence reports." },
      { property: "og:title", content: "Reports — CyberInfo" },
      { property: "og:description", content: "Generate, preview and export SOC incident and threat intelligence reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const reports = [
  { id: "executive", title: "Executive Summary", description: "High-level incident trends and risk posture for leadership." },
  { id: "incident", title: "Incident Response Report", description: "Detailed incident timeline, IOCs, and remediation actions." },
  { id: "threat", title: "Threat Intelligence Brief", description: "Weekly threat feed summary and correlation findings." },
  { id: "mitre", title: "MITRE ATT&CK Coverage", description: "Adversary technique coverage and gap analysis." },
  { id: "compliance", title: "Compliance Report", description: "Audit-ready evidence of incident handling and response." },
  { id: "metrics", title: "SOC Metrics", description: "MTTR, MTTD, open/closed incident ratios, and analyst workload." },
];

const ranges = [
  { id: "7", label: "Last 7 days" },
  { id: "30", label: "Last 30 days" },
  { id: "90", label: "Last 90 days" },
  { id: "all", label: "All time" },
];

const schedules = ["Daily", "Weekly", "Monthly", "On demand"];

function withinRange(iso: string | undefined, range: string) {
  if (range === "all") return true;
  if (!iso) return false;
  const days = Number(range);
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t <= days * 86_400_000;
}

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function toCsv(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/\s+/g, " ")}"`;
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

function ReportsPage() {
  const [selected, setSelected] = useState<string[]>(["executive", "incident"]);
  const [range, setRange] = useState("30");
  const [schedule, setSchedule] = useState("Weekly");
  const [generated, setGenerated] = useState(false);
  const [generating, setGenerating] = useState(false);

  const incidentsQ = useQuery({ queryKey: ["incidents"], queryFn: () => listIncidentsFn() });
  const statsQ = useQuery({ queryKey: ["stats"], queryFn: () => getStatsFn() });
  const feedsQ = useQuery({ queryKey: ["feeds"], queryFn: () => getFeedsFn() });
  const corrQ = useQuery({ queryKey: ["correlations"], queryFn: () => getCorrelationsFn() });

  const loading = incidentsQ.isLoading || statsQ.isLoading;

  const incidents: Incident[] = useMemo(
    () => (incidentsQ.data ?? []).filter((i) => withinRange(i.created_at, range)),
    [incidentsQ.data, range]
  );
  const feeds: FeedEntry[] = useMemo(() => feedsQ.data ?? [], [feedsQ.data]);
  const correlations: Correlation[] = useMemo(() => corrQ.data ?? [], [corrQ.data]);

  const summary = useMemo(() => {
    const bySeverity: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    const techniques: Record<string, string> = {};
    let riskSum = 0;
    for (const i of incidents) {
      bySeverity[i.severity] = (bySeverity[i.severity] ?? 0) + 1;
      byStatus[i.status] = (byStatus[i.status] ?? 0) + 1;
      riskSum += i.risk_score ?? 0;
      for (const t of i.techniques ?? []) techniques[t.id] = t.name;
    }
    const open = incidents.filter((i) => !/resolved|closed/i.test(i.status)).length;
    return {
      total: incidents.length,
      open,
      resolved: incidents.length - open,
      avgRisk: incidents.length ? Math.round(riskSum / incidents.length) : 0,
      bySeverity,
      byStatus,
      techniques: Object.entries(techniques).sort((a, b) => a[0].localeCompare(b[0])),
      ransomwareFeeds: feeds.filter((f) => f.ransomware && f.ransomware !== "Unknown").length,
    };
  }, [incidents, feeds]);

  // Real, correlation-derived technical findings — every number here comes
  // directly from actual incidents/correlations, not fabricated text.
  const findings = useMemo(() => {
    const tacticCounts = new Map<string, number>();
    for (const c of correlations) tacticCounts.set(c.mitreTactic, (tacticCounts.get(c.mitreTactic) ?? 0) + 1);
    const topTactics = [...tacticCounts.entries()]
      .map(([tactic, count]) => ({ tactic, count, pct: correlations.length ? Math.round((count / correlations.length) * 100) : 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const techniqueCounts = new Map<string, { name: string; count: number }>();
    for (const i of incidents) {
      for (const t of i.techniques ?? []) {
        const existing = techniqueCounts.get(t.id);
        techniqueCounts.set(t.id, { name: t.name, count: (existing?.count ?? 0) + 1 });
      }
    }
    const topTechniques = [...techniqueCounts.entries()]
      .map(([id, v]) => ({ id, name: v.name, count: v.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const sourceCounts = new Map<string, number>();
    for (const i of incidents) sourceCounts.set(i.source ?? "Manual Report", (sourceCounts.get(i.source ?? "Manual Report") ?? 0) + 1);
    const topSource = [...sourceCounts.entries()].sort((a, b) => b[1] - a[1])[0];

    const actors = new Set<string>();
    const malware = new Set<string>();
    let cveCount = 0;
    let aiRiskSum = 0;
    let aiRiskCount = 0;
    let criticalAiRisk = 0;
    for (const i of incidents) {
      for (const a of i.entities?.byType?.threat_actor ?? []) actors.add(a);
      for (const m of i.entities?.byType?.malware ?? []) malware.add(m);
      if ((i.entities?.byType?.cve?.length ?? 0) > 0) cveCount += 1;
      if (i.risk_assessment?.score != null) {
        aiRiskSum += i.risk_assessment.score;
        aiRiskCount += 1;
        if (i.risk_assessment.riskLevel === "Critical") criticalAiRisk += 1;
      }
    }

    const topCorrelation = correlations[0];

    return {
      topTactics,
      topTechniques,
      topSource,
      actors: [...actors],
      malware: [...malware],
      cveCount,
      avgAiRisk: aiRiskCount ? Math.round(aiRiskSum / aiRiskCount) : null,
      criticalAiRisk,
      topCorrelation,
    };
  }, [incidents, correlations]);

  const narrative = useMemo(() => {
    if (incidents.length === 0) return null;
    const parts: string[] = [];

    if (findings.topSource) {
      const distinctSources = new Set(incidents.map((i) => i.source ?? "Manual Report")).size;
      parts.push(
        `Across the reporting period, ${summary.total} incident${summary.total === 1 ? "" : "s"} were logged from ${distinctSources} distinct source${distinctSources === 1 ? "" : "s"}, most frequently ${findings.topSource[0]} (${findings.topSource[1]} incident${findings.topSource[1] === 1 ? "" : "s"}).`,
      );
    }

    if (findings.topTactics.length > 0) {
      const [lead, ...rest] = findings.topTactics;
      parts.push(
        `MITRE ATT&CK correlation mapped ${correlations.length} technique instance${correlations.length === 1 ? "" : "s"} across ${new Set(correlations.map((c) => c.mitreTactic)).size} tactic${new Set(correlations.map((c) => c.mitreTactic)).size === 1 ? "" : "s"}, concentrated primarily in ${lead.tactic} (${lead.pct}% of correlation matches)${rest.length ? `, followed by ${rest.map((r) => `${r.tactic} (${r.pct}%)`).join(" and ")}` : ""}.`,
      );
    }

    if (findings.topTechniques.length > 0) {
      parts.push(
        `The most frequently observed technique was ${findings.topTechniques[0].id} (${findings.topTechniques[0].name}), appearing in ${findings.topTechniques[0].count} incident${findings.topTechniques[0].count === 1 ? "" : "s"}.`,
      );
    }

    if (findings.actors.length > 0 || findings.malware.length > 0) {
      const bits: string[] = [];
      if (findings.actors.length > 0) bits.push(`${findings.actors.length} incident-linked threat actor${findings.actors.length === 1 ? "" : "s"} (${findings.actors.slice(0, 4).join(", ")})`);
      if (findings.malware.length > 0) bits.push(`${findings.malware.length} known malware famil${findings.malware.length === 1 ? "y" : "ies"} (${findings.malware.slice(0, 4).join(", ")})`);
      parts.push(`AI entity extraction identified ${bits.join(" and ")} across the incident set.`);
    }

    if (findings.cveCount > 0) {
      parts.push(`${findings.cveCount} incident${findings.cveCount === 1 ? "" : "s"} referenced at least one CVE identifier.`);
    }

    if (findings.topCorrelation) {
      parts.push(
        `The highest-confidence correlation this period matched "${findings.topCorrelation.matchedIncident}" to the ${findings.topCorrelation.mitreTactic} tactic at ${findings.topCorrelation.confidence}% confidence, sourced from ${findings.topCorrelation.threatSource}.`,
      );
    }

    if (findings.avgAiRisk != null) {
      parts.push(
        `Average AI-assessed risk score across analyzed incidents is ${findings.avgAiRisk}/100${findings.criticalAiRisk > 0 ? `, with ${findings.criticalAiRisk} incident${findings.criticalAiRisk === 1 ? "" : "s"} rated Critical risk requiring immediate remediation` : ""}.`,
      );
    }

    return parts.join(" ");
  }, [incidents, correlations, findings, summary.total]);

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setGenerated(false);
  };

  const generate = () => {
    if (selected.length === 0) return;
    setGenerating(true);
    setTimeout(() => {
      setGenerating(false);
      setGenerated(true);
    }, 600);
  };

  const stamp = new Date().toISOString().slice(0, 10);

  const exportJson = () =>
    download(
      `cyberinfo-report-${stamp}.json`,
      JSON.stringify(
        {
          generated_at: new Date().toISOString(),
          range: ranges.find((r) => r.id === range)?.label,
          sections: selected,
          summary,
          technical_findings: findings,
          narrative,
          incidents,
          correlations: selected.includes("threat") ? correlations : undefined,
          feeds: selected.includes("threat") ? feeds.slice(0, 50) : undefined,
        },
        null,
        2
      ),
      "application/json"
    );

  const exportCsv = () =>
    download(
      `cyberinfo-incidents-${stamp}.csv`,
      toCsv(
        incidents.map((i) => ({
          id: i.id,
          title: i.title,
          severity: i.severity,
          status: i.status,
          risk_score: i.risk_score,
          category: i.category,
          assigned_to: i.assigned_to ?? "",
          created_at: i.created_at,
        }))
      ),
      "text/csv"
    );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Build, preview and export SOC reports for stakeholders and compliance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={generate}
            disabled={selected.length === 0 || generating || loading}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
            {generating ? "Generating…" : "Generate report"}
          </button>
          <button
            onClick={() => window.print()}
            disabled={!generated}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            <Printer className="h-4 w-4" /> PDF
          </button>
          <button
            onClick={exportCsv}
            disabled={!generated}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            <Table2 className="h-4 w-4" /> CSV
          </button>
          <button
            onClick={exportJson}
            disabled={!generated}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-secondary disabled:opacity-40"
          >
            <FileJson className="h-4 w-4" /> JSON
          </button>
        </div>
      </div>

      {/* Range selector */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Reporting period</span>
        {ranges.map((r) => (
          <button
            key={r.id}
            onClick={() => {
              setRange(r.id);
              setGenerated(false);
            }}
            className={cn(
              "rounded-lg border px-3 py-1.5 text-sm transition-colors",
              range === r.id ? "border-cyan bg-cyan/10 text-cyan" : "border-border text-foreground hover:bg-secondary"
            )}
          >
            {r.label}
          </button>
        ))}
        <span className="ml-auto text-sm text-muted-foreground">
          {loading ? "Loading…" : `${incidents.length} incidents in scope`}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 print:hidden">
        {reports.map((report) => {
          const isSelected = selected.includes(report.id);
          return (
            <button
              key={report.id}
              type="button"
              onClick={() => toggle(report.id)}
              className={cn(
                "cursor-pointer rounded-xl border p-5 text-left transition-all hover:border-cyan/30",
                isSelected ? "border-cyan bg-cyan/5" : "border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25"
              )}
            >
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan/10">
                  <FileText className="h-5 w-5 text-cyan" />
                </div>
                <div
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded border",
                    isSelected ? "border-cyan bg-cyan" : "border-border"
                  )}
                >
                  {isSelected && <Check className="h-3.5 w-3.5 text-primary-foreground" />}
                </div>
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">{report.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{report.description}</p>
            </button>
          );
        })}
      </div>

      {/* Preview */}
      {generated && (
        <div className="space-y-6 rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-6">
          <header className="border-b border-border/60 pb-4">
            <h2 className="text-xl font-semibold text-foreground">CyberInfo SOC Report</h2>
            <p className="text-sm text-muted-foreground">
              {ranges.find((r) => r.id === range)?.label} · generated {new Date().toLocaleString()} · sections:{" "}
              {selected.map((s) => reports.find((r) => r.id === s)?.title).join(", ")}
            </p>
          </header>

          {selected.includes("executive") && (
            <Section title="Executive Summary">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Total incidents" value={summary.total} />
                <Metric label="Open" value={summary.open} />
                <Metric label="Resolved" value={summary.resolved} />
                <Metric label="Avg risk score" value={summary.avgRisk} />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {summary.bySeverity.Critical ?? 0} critical and {summary.bySeverity.High ?? 0} high-severity incidents were
                recorded in this period, with {summary.open} still open. Average risk score across the portfolio is{" "}
                {summary.avgRisk}/100.
              </p>
              {narrative && (
                <div className="mt-4 rounded-lg border border-cyan/20 bg-cyan/5 p-4">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-cyan">
                    Technical Findings (AI-Correlated)
                  </p>
                  <p className="text-sm leading-relaxed text-foreground/90">{narrative}</p>
                </div>
              )}
            </Section>
          )}

          {selected.includes("incident") && (
            <Section title="Incident Response Report">
              <ReportTable
                head={["ID", "Title", "Severity", "Status", "Risk"]}
                rows={incidents.slice(0, 25).map((i) => [i.id, i.title, i.severity, i.status, String(i.risk_score ?? "—")])}
              />
              {incidents.length > 25 && (
                <p className="mt-2 text-xs text-muted-foreground">Showing 25 of {incidents.length}; full set included in exports.</p>
              )}
            </Section>
          )}

          {selected.includes("threat") && (
            <Section title="Threat Intelligence Brief">
              <p className="mb-3 text-sm text-muted-foreground">
                {feeds.length} feed entries tracked, {summary.ransomwareFeeds} linked to known ransomware campaigns,{" "}
                {correlations.length} correlation matches.
                {findings.actors.length > 0 && ` ${findings.actors.length} named threat actor(s) identified: ${findings.actors.join(", ")}.`}
                {findings.malware.length > 0 && ` ${findings.malware.length} known malware famil${findings.malware.length === 1 ? "y" : "ies"}: ${findings.malware.join(", ")}.`}
              </p>
              {findings.topTactics.length > 0 && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  {findings.topTactics.map((t) => (
                    <div key={t.tactic} className="rounded-lg border border-border/40 bg-secondary/30 p-2.5">
                      <p className="text-xs text-muted-foreground">{t.tactic}</p>
                      <p className="text-lg font-semibold text-foreground">{t.pct}%</p>
                      <p className="text-[11px] text-muted-foreground">{t.count} match{t.count === 1 ? "" : "es"}</p>
                    </div>
                  ))}
                </div>
              )}
              <ReportTable
                head={["Threat source", "Matched incident", "Tactic", "Confidence"]}
                rows={correlations.slice(0, 15).map((c) => [c.threatSource, c.matchedIncident, c.mitreTactic, `${c.confidence}%`])}
              />
            </Section>
          )}

          {selected.includes("mitre") && (
            <Section title="MITRE ATT&CK Coverage">
              {findings.topTechniques.length === 0 ? (
                <p className="text-sm text-muted-foreground">No techniques mapped in this period.</p>
              ) : (
                <div className="space-y-2">
                  {findings.topTechniques.map((t) => {
                    const pct = Math.round((t.count / summary.total) * 100);
                    return (
                      <div key={t.id}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-foreground">{t.id} · {t.name}</span>
                          <span className="text-muted-foreground">{t.count} incident{t.count === 1 ? "" : "s"}</span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div className="h-full rounded-full bg-cyan" style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {summary.techniques.length > findings.topTechniques.length && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {summary.techniques
                    .filter(([id]) => !findings.topTechniques.some((t) => t.id === id))
                    .map(([id, name]) => (
                      <span key={id} className="rounded-md border border-cyan/30 bg-cyan/5 px-2.5 py-1 text-xs text-cyan">
                        {id} · {name}
                      </span>
                    ))}
                </div>
              )}
            </Section>
          )}

          {selected.includes("compliance") && (
            <Section title="Compliance Report">
              <ReportTable
                head={["Status", "Incidents"]}
                rows={Object.entries(summary.byStatus).map(([k, v]) => [k, String(v)])}
              />
              <p className="mt-2 text-xs text-muted-foreground">
                Evidence of handling: every incident carries an immutable timeline of actor, action and timestamp.
              </p>
            </Section>
          )}

          {selected.includes("metrics") && (
            <Section title="SOC Metrics">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Metric label="Critical" value={summary.bySeverity.Critical ?? 0} />
                <Metric label="High" value={summary.bySeverity.High ?? 0} />
                <Metric label="Medium" value={summary.bySeverity.Medium ?? 0} />
                <Metric label="Low / Info" value={(summary.bySeverity.Low ?? 0) + (summary.bySeverity.Info ?? 0)} />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Resolution rate {summary.total ? Math.round((summary.resolved / summary.total) * 100) : 0}% ·{" "}
                {summary.open} incidents currently in the analyst queue.
              </p>
            </Section>
          )}
        </div>
      )}

      <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-5 print:hidden">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan/10">
            <Calendar className="h-5 w-5 text-cyan" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Report Schedule</h3>
            <p className="text-sm text-muted-foreground">
              {schedule === "On demand"
                ? "Reports are generated manually on demand."
                : `${schedule} report delivery is active for the selected sections.`}
            </p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {schedules.map((s) => (
            <button
              key={s}
              onClick={() => setSchedule(s)}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm transition-colors",
                schedule === s ? "border-cyan bg-cyan/10 text-cyan" : "border-border text-foreground hover:bg-secondary"
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-cyan">{title}</h3>
      {children}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border/60 bg-secondary/40 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold text-foreground">{value}</p>
    </div>
  );
}

function ReportTable({ head, rows }: { head: string[]; rows: string[][] }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No data in this period.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full text-left text-sm">
        <thead className="bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={idx} className="border-t border-border/40">
              {r.map((cell, i) => (
                <td key={i} className="px-3 py-2 text-foreground/90">
                  <span className="line-clamp-2">{cell}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
