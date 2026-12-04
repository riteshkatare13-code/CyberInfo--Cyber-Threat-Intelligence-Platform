import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Link2,
  Loader2,
  Search,
  ShieldAlert,
  Upload,
  Radar,
  ExternalLink,
  Clock,
  X,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { SeverityBadge } from "@/components/severity-badge";
import { StatusBadge } from "@/components/status-badge";
import { RequirePermission } from "@/components/require-permission";
import { listMyIncidentsFn, correlateIncidentFn, deleteIncidentFn } from "@/lib/incident-functions";
import { UploadIncidentReportModal } from "@/components/upload-incident-report-modal";
import { TiltCard } from "@/components/effects/tilt-card";
import { toast } from "sonner";
import type { Incident } from "@/lib/types";

export const Route = createFileRoute("/_app/my-incidents")({
  head: () => ({
    meta: [
      { title: "My Uploaded Incidents | CyberInfo SOC" },
      {
        name: "description",
        content:
          "Review the incidents you uploaded and run on-demand threat correlation to surface related attacks across the catalogue.",
      },
      { property: "og:title", content: "My Uploaded Incidents | CyberInfo SOC" },
      {
        property: "og:description",
        content:
          "Analyst workspace for uploaded incidents with on-demand correlation against the full incident catalogue.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => (
    <RequirePermission permission="correlation.view">
      <MyIncidentsPage />
    </RequirePermission>
  ),
});

type CorrelationResult = Awaited<ReturnType<typeof correlateIncidentFn>>;

function MyIncidentsPage() {
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [result, setResult] = useState<CorrelationResult | null>(null);
  const [tab, setTab] = useState<"incidents" | "cve" | "rapid7">("incidents");

  const { data: incidents = [], isLoading } = useQuery({
    queryKey: ["my-incidents"],
    queryFn: () => listMyIncidentsFn(),
  });

  const queryClient = useQueryClient();
  const deleteIncident = useMutation({
    mutationFn: (id: string) => deleteIncidentFn({ data: { id } }),
    onSuccess: (_, id) => {
      toast.success("Incident deleted");
      if (selected?.id === id) {
        setSelected(null);
        setResult(null);
      }
      queryClient.invalidateQueries({ queryKey: ["my-incidents"] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err: Error) => {
      toast.error("Could not delete incident", { description: err.message });
    },
  });

  const correlate = useMutation({
    mutationFn: (id: string) => correlateIncidentFn({ data: { id } }),
    onSuccess: (data) => setResult(data),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return incidents;
    return incidents.filter((i) =>
      [i.id, i.title, i.severity, i.status, i.category, i.affected_systems ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [incidents, search]);

  const runCorrelation = (incident: Incident) => {
    setSelected(incident);
    setResult(null);
    setTab("incidents");
    correlate.mutate(incident.id);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">My Uploaded Incidents</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Incidents you reported. Run the correlation engine on any of them to reveal related
            attacks across the full catalogue.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90"
          >
            <Upload className="h-4 w-4" />
            Upload Report (PDF/URL)
          </button>
          <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search my incidents..."
            className="h-10 w-full rounded-lg border border-input bg-secondary px-9 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20 md:w-72"
          />
        </div>
        </div>
      </header>

      <UploadIncidentReportModal open={uploadOpen} onClose={() => setUploadOpen(false)} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Uploaded by me" value={incidents.length} icon={Upload} tone="text-cyan" />
        <StatCard
          label="Critical / High"
          value={incidents.filter((i) => i.severity === "Critical" || i.severity === "High").length}
          icon={ShieldAlert}
          tone="text-critical"
        />
        <StatCard
          label="Correlated matches"
          value={
            (result?.matches.length ?? 0) +
            (result?.cve_matches.length ?? 0) +
            (result?.rapid7_matches.length ?? 0)
          }
          icon={Link2}
          tone="text-high"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* Uploaded incidents */}
        <section className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25">
          <div className="border-b border-border/60 px-5 py-4">
            <h2 className="text-sm font-semibold text-foreground">Your incident uploads</h2>
          </div>

          {isLoading ? (
            <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading your incidents...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No incidents uploaded under your account yet. Create one from Incident Management and
              it will appear here.
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {filtered.map((incident) => {
                const isActive = selected?.id === incident.id;
                const busy = isActive && correlate.isPending;
                return (
                  <li
                    key={incident.id}
                    className={cn(
                      "flex flex-col gap-3 px-5 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between",
                      isActive ? "bg-secondary/60" : "hover:bg-secondary/30",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-cyan">{incident.id}</span>
                        <SeverityBadge severity={incident.severity} />
                        <StatusBadge status={incident.status} />
                      </div>
                      <p className="mt-1 truncate text-sm font-medium text-foreground">
                        {incident.title}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        {new Date(incident.created_at).toLocaleString()}
                        {incident.affected_systems ? ` · ${incident.affected_systems}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => runCorrelation(incident)}
                        disabled={busy}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:bg-primary/90 disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Radar className="h-3.5 w-3.5" />
                        )}
                        {busy ? "Correlating..." : "Run correlation"}
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Permanently delete incident ${incident.id}? This cannot be undone.`)) {
                            deleteIncident.mutate(incident.id);
                          }
                        }}
                        disabled={deleteIncident.isPending}
                        title="Delete incident"
                        className="rounded-lg border border-border p-2 text-muted-foreground transition-colors hover:border-critical/40 hover:text-critical disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Correlation output */}
        <section className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
            <div>
              <h2 className="text-sm font-semibold text-foreground">Correlation results</h2>
              {result && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Scanned {result.scanned.incidents.toLocaleString()} incidents,{" "}
                  {result.scanned.cve.toLocaleString()} CVE records and{" "}
                  {result.scanned.rapid7.toLocaleString()} Rapid7 posts
                </p>
              )}
            </div>
            {result && (
              <button
                onClick={() => {
                  setResult(null);
                  setSelected(null);
                }}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                aria-label="Clear correlation results"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {!selected ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center">
              <Radar className="h-8 w-8 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Select one of your incidents and run correlation. Results stay hidden until you
                trigger the engine.
              </p>
            </div>
          ) : correlate.isPending ? (
            <div className="flex items-center gap-2 p-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Correlating <span className="font-mono text-cyan">{selected.id}</span> against the
              catalogue...
            </div>
          ) : correlate.isError ? (
            <div className="p-6 text-sm text-critical">
              Correlation failed: {(correlate.error as Error).message}
            </div>
          ) : result ? (
            <div>
              <div className="flex gap-1 border-b border-border/60 px-3 pt-3">
                {(
                  [
                    ["incidents", "Incidents", result.matches.length],
                    ["cve", "CVE Database", result.cve_matches.length],
                    ["rapid7", "Rapid7 Research", result.rapid7_matches.length],
                  ] as const
                ).map(([key, label, count]) => (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={cn(
                      "rounded-t-lg px-3 py-2 text-xs font-medium transition-colors",
                      tab === key
                        ? "bg-secondary text-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                    <span className="ml-1.5 rounded bg-cyan/15 px-1.5 py-0.5 text-[10px] text-cyan">
                      {count}
                    </span>
                  </button>
                ))}
              </div>

              {tab === "incidents" &&
                (result.matches.length === 0 ? (
                  <EmptyTab source="incidents" id={selected.id} />
                ) : (
                  <ul className="divide-y divide-border/60">
                    {result.matches.map((match) => (
                      <li key={match.incident.id} className="space-y-2 px-5 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-cyan">
                                {match.incident.id}
                              </span>
                              <SeverityBadge severity={match.incident.severity} />
                            </div>
                            <p className="mt-1 text-sm font-medium text-foreground">
                              {match.incident.title}
                            </p>
                          </div>
                          <ConfidenceRing score={match.score} />
                        </div>

                        <ReasonList reasons={match.reasons} />

                        {match.shared_iocs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {match.shared_iocs.slice(0, 6).map((ioc) => (
                              <span
                                key={ioc}
                                className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] text-foreground/80"
                              >
                                {ioc}
                              </span>
                            ))}
                          </div>
                        )}

                        {match.incident.reference_url && (
                          <ReferenceLink href={match.incident.reference_url} label="Reference" />
                        )}
                      </li>
                    ))}
                  </ul>
                ))}

              {tab === "cve" &&
                (result.cve_matches.length === 0 ? (
                  <EmptyTab source="CVE records" id={selected.id} />
                ) : (
                  <ul className="divide-y divide-border/60">
                    {result.cve_matches.map((cve) => (
                      <li key={cve.cve_id} className="space-y-2 px-5 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs text-cyan">{cve.cve_id}</span>
                              <SeverityBadge severity={cve.severity} />
                              {cve.cvss != null && (
                                <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-foreground/80">
                                  CVSS {cve.cvss.toFixed(1)}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-medium text-foreground">{cve.title}</p>
                            {(cve.vendor || cve.product) && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {[cve.vendor, cve.product].filter(Boolean).join(" · ")}
                              </p>
                            )}
                          </div>
                          <ConfidenceRing score={cve.score} />
                        </div>

                        <ReasonList reasons={cve.reasons} />
                        <ReferenceLink
                          href={
                            cve.reference_url ?? `https://www.cve.org/CVERecord?id=${cve.cve_id}`
                          }
                          label="View on cve.org"
                        />
                      </li>
                    ))}
                  </ul>
                ))}

              {tab === "rapid7" &&
                (result.rapid7_matches.length === 0 ? (
                  <EmptyTab source="Rapid7 research" id={selected.id} />
                ) : (
                  <ul className="divide-y divide-border/60">
                    {result.rapid7_matches.map((post) => (
                      <li key={post.slug} className="space-y-2 px-5 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <SeverityBadge severity={post.severity} />
                              {post.cves.slice(0, 3).map((c) => (
                                <span
                                  key={c}
                                  className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground/80"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                            <p className="mt-1 text-sm font-medium text-foreground">{post.title}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                              {post.summary}
                            </p>
                          </div>
                          <ConfidenceRing score={post.score} />
                        </div>

                        <ReasonList reasons={post.reasons} />

                        {post.mitigation && (
                          <div className="rounded-lg border border-cyan/25 bg-cyan/5 p-3">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-cyan">
                              Mitigation strategy
                            </p>
                            <p className="mt-1 line-clamp-4 text-xs text-foreground/80">
                              {post.mitigation}
                            </p>
                          </div>
                        )}

                        <ReferenceLink href={post.url} label="Read on Rapid7" />
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  tone: string;
}) {
  return (
    <TiltCard maxTilt={4}>
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="icon-orbit flex h-9 w-9 items-center justify-center rounded-lg bg-secondary">
          <Icon className={cn("h-4 w-4", tone)} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-lg font-semibold text-foreground">{value}</p>
        </div>
      </div>
    </TiltCard>
  );
}

function ConfidenceRing({ score }: { score: number }) {
  const tone = score >= 70 ? "text-critical" : score >= 45 ? "text-high" : "text-medium";
  return (
    <div className="shrink-0 text-right">
      <p className={cn("text-lg font-semibold tabular-nums", tone)}>{score}%</p>
      <p className="text-[11px] text-muted-foreground">confidence</p>
    </div>
  );
}

function ReasonList({ reasons }: { reasons: string[] }) {
  return (
    <ul className="space-y-1">
      {reasons.map((reason) => (
        <li key={reason} className="flex items-start gap-2 text-xs text-muted-foreground">
          <Link2 className="mt-0.5 h-3 w-3 shrink-0 text-cyan" />
          <span>{reason}</span>
        </li>
      ))}
    </ul>
  );
}

function ReferenceLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-xs text-cyan hover:underline"
    >
      {label} <ExternalLink className="h-3 w-3" />
    </a>
  );
}

function EmptyTab({ source, id }: { source: string; id: string }) {
  return (
    <div className="p-10 text-center text-sm text-muted-foreground">
      No correlated {source} found for <span className="font-mono text-cyan">{id}</span>.
    </div>
  );
}
