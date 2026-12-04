import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import {
  Shield,
  Plus,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Clock,
  TrendingUp,
  ChevronRight,
  BarChart3,
  ShieldCheck,
  X as XIcon,
} from "lucide-react";
import { listIncidentsFn, getStatsFn, listReviewQueueFn, verifyIncidentFn } from "@/lib/incident-functions";
import { SeverityBadge } from "@/components/severity-badge";
import { StatusBadge } from "@/components/status-badge";
import { CreateIncidentModal } from "@/components/create-incident-modal";
import { IncidentDetailPanel } from "@/components/incident-detail-panel";
import { TiltCard } from "@/components/effects/tilt-card";
import { useAuth } from "@/lib/session";
import { toast } from "sonner";
import { useState, useMemo } from "react";
import { cn } from "@/lib/utils";
import type { Incident } from "@/lib/types";

const CVE_RE = /CVE-\d{4}-\d{4,7}/i;

/** Original CVE identifier for an incident, taken from its id, title, or IOCs. */
function cveIdOf(incident: Incident): string | null {
  const fromId = incident.id.match(CVE_RE);
  if (fromId) return fromId[0].toUpperCase();
  const fromTitle = incident.title.match(CVE_RE);
  if (fromTitle) return fromTitle[0].toUpperCase();
  for (const ioc of incident.iocs ?? []) {
    const match = String((ioc as { value?: string }).value ?? "").match(CVE_RE);
    if (match) return match[0].toUpperCase();
  }
  return null;
}


const incidentsQuery = queryOptions({
  queryKey: ["incidents"],
  queryFn: () => listIncidentsFn(),
});

const statsQuery = queryOptions({
  queryKey: ["stats"],
  queryFn: () => getStatsFn(),
});

const reviewQueueQuery = queryOptions({
  queryKey: ["review-queue"],
  queryFn: () => listReviewQueueFn(),
});

export const Route = createFileRoute("/_app/incidents")({
  component: IncidentsPage,
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(incidentsQuery);
    await context.queryClient.ensureQueryData(statsQuery);
  },
  head: () => ({
    meta: [
      { title: "Incident Management — CyberInfo" },
      { name: "description", content: "Manage security incidents, track severity, and assign analysts." },
    ],
  }),
});

function IncidentsPage() {
  const incidents = useSuspenseQuery(incidentsQuery);
  const stats = useSuspenseQuery(statsQuery);
  const auth = useAuth();
  const canVerify = auth.can("incidents.verify");
  const search = useSearch({ from: "/_app/incidents" });
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>((search as { id?: string }).id || null);
  const [searchTerm, setSearchTerm] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<string>("All");

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qCve = q.replace(/\s+/g, "");
    return incidents.data.filter((incident) => {
      const cve = cveIdOf(incident);
      const matchesSearch =
        !q ||
        incident.id.toLowerCase().includes(q) ||
        (!!cve && cve.toLowerCase().includes(qCve)) ||
        incident.title.toLowerCase().includes(q) ||
        incident.assigned_to?.toLowerCase().includes(q) ||
        incident.category.toLowerCase().includes(q);
      const matchesSeverity = severityFilter === "All" || incident.severity === severityFilter;
      const matchesStatus = statusFilter === "All" || incident.status === statusFilter;
      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [incidents.data, searchTerm, severityFilter, statusFilter]);


  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Incident Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track, triage, and respond to security incidents across the enterprise.
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-cyan/20"
        >
          <Plus className="h-4 w-4" />
          Create Incident
        </button>
      </div>

      {canVerify && <ReviewQueuePanel />}

      {/* Stats cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Incidents"
          value={stats.data.total}
          icon={BarChart3}
          color="cyan"
        />
        <StatCard
          label="Open"
          value={stats.data.open}
          icon={Clock}
          color="high"
        />
        <StatCard
          label="Resolved"
          value={stats.data.resolved}
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          label="Avg Risk Score"
          value={stats.data.avg_risk}
          icon={TrendingUp}
          color="info"
        />
      </div>

      {/* Severity breakdown */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SeverityCountCard severity="Critical" count={stats.data.critical} />
        <SeverityCountCard severity="High" count={stats.data.high} />
        <SeverityCountCard severity="Medium" count={stats.data.medium} />
        <SeverityCountCard severity="Low" count={stats.data.low} />
        <SeverityCountCard severity="Info" count={stats.data.info} />
      </div>

      {/* Filters */}
      <div className="glass-panel flex flex-col gap-3 rounded-xl p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by CVE ID, incident ID, title, assignee, or category..."
            className="w-full rounded-lg border border-input bg-secondary px-9 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
          />
        </div>
        <div className="flex gap-2">
          <FilterSelect value={severityFilter} onChange={setSeverityFilter} options={["All", "Critical", "High", "Medium", "Low", "Info"]} label="Severity" />
          <FilterSelect value={statusFilter} onChange={setStatusFilter} options={["All", "New", "Triaging", "In Progress", "Contained", "Resolved", "Closed"]} label="Status" />
        </div>
      </div>

      {/* Table */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="overflow-x-auto cyber-scrollbar">
          <table className="w-full text-sm">
            <thead className="bg-secondary/50 text-left">
              <tr>
                <th className="px-4 py-3 font-medium text-muted-foreground">Incident</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">CVE ID</th>

                <th className="px-4 py-3 font-medium text-muted-foreground">Severity</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Status</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Source</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Assignee</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Risk Score</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Created</th>
                <th className="px-4 py-3 font-medium text-muted-foreground">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {filtered.map((incident) => (
                <tr
                  key={incident.id}
                  onClick={() => setSelectedId(incident.id)}
                  className={cn(
                    "relative cursor-pointer transition-colors",
                    selectedId === incident.id
                      ? "bg-cyan/5 shadow-[inset_2px_0_0_0] shadow-cyan"
                      : "hover:bg-secondary/40"
                  )}
                >
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{incident.id}</div>
                    <div className="max-w-xs truncate text-muted-foreground">{incident.title}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {cveIdOf(incident) ? (
                      <span className="rounded-md bg-cyan/10 px-2 py-1 text-cyan">{cveIdOf(incident)}</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={incident.status} />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{incident.source}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-6 w-6 items-center justify-center rounded-full bg-cyan/10 text-xs font-semibold text-cyan">
                        {incident.assigned_to
                          ?.split(" ")
                          .map((n) => n[0])
                          .join("")
                          .toUpperCase()
                          .slice(0, 2) || "UN"}
                      </div>
                      <span className="text-foreground">{incident.assigned_to || "Unassigned"}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-secondary">
                        <div
                          className={cn(
                            "h-full rounded-full",
                            incident.risk_score >= 80 ? "bg-critical" : incident.risk_score >= 60 ? "bg-high" : "bg-cyan"
                          )}
                          style={{ width: `${incident.risk_score}%` }}
                        />
                      </div>
                      <span className="text-xs font-medium text-foreground">{incident.risk_score}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(incident.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <button className="text-cyan hover:underline text-xs font-medium">View details</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-sm text-muted-foreground">
                    No incidents match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CreateIncidentModal open={modalOpen} onClose={() => setModalOpen(false)} />
      <IncidentDetailPanel incidentId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}

/**
 * SOC-analyst-only queue of standard-user-submitted incidents awaiting
 * verification (plus previously rejected ones, kept for reference). An
 * incident only enters the main incident set — dashboard, stats, search,
 * correlation — once approved here.
 */
function ReviewQueuePanel() {
  const queryClient = useQueryClient();
  const queue = useQuery(reviewQueueQuery);

  const verify = useMutation({
    mutationFn: (vars: { id: string; action: "approve" | "reject" }) => verifyIncidentFn({ data: vars }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["review-queue"] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      toast.success(vars.action === "approve" ? "Incident approved and added to the database." : "Incident rejected.");
    },
    onError: (err: Error) => toast.error(err.message || "Action failed."),
  });

  const pending = (queue.data ?? []).filter((i) => i.status === "Pending Verification");
  if (queue.isLoading || pending.length === 0) return null;

  return (
    <div className="glass-panel rounded-xl border border-amber-500/30 p-4">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10">
          <ShieldCheck className="h-4 w-4 text-amber-500" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Pending Verification <span className="text-amber-500">({pending.length})</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Reported by standard users — approve to add to the incident database, or reject.
          </p>
        </div>
      </div>
      <div className="space-y-2">
        {pending.map((incident) => (
          <div
            key={incident.id}
            className="flex flex-col gap-3 rounded-lg border border-border/60 bg-secondary/30 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-muted-foreground">{incident.id}</span>
                <SeverityBadge severity={incident.severity} />
              </div>
              <div className="mt-0.5 truncate text-sm font-medium text-foreground">{incident.title}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Reported by {incident.reported_by} · {new Date(incident.created_at).toLocaleString()}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                disabled={verify.isPending}
                onClick={() => verify.mutate({ id: incident.id, action: "reject" })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-critical/30 bg-critical/10 px-3 py-1.5 text-xs font-medium text-critical hover:bg-critical/20 disabled:opacity-50"
              >
                <XIcon className="h-3.5 w-3.5" />
                Reject
              </button>
              <button
                disabled={verify.isPending}
                onClick={() => verify.mutate({ id: incident.id, action: "approve" })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ElementType;
  color: "cyan" | "high" | "emerald" | "info";
}) {
  const colorClasses = {
    cyan: "bg-cyan/10 text-cyan",
    high: "bg-high/10 text-high",
    emerald: "bg-emerald-500/10 text-emerald-500",
    info: "bg-info/10 text-info",
  };

  return (
    <TiltCard maxTilt={5} className="h-full">
      <div className="p-4">
        <div className="flex items-center justify-between">
          <div className={cn("icon-orbit rounded-lg p-2", colorClasses[color])}>
            <Icon className="h-5 w-5" />
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className="mt-3">
          <div className="text-2xl font-semibold text-foreground">{value}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </div>
    </TiltCard>
  );
}

function SeverityCountCard({ severity, count }: { severity: string; count: number }) {
  return (
    <TiltCard maxTilt={4}>
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan/10">
            <AlertTriangle className="h-4 w-4 text-cyan" />
          </div>
          <div>
            <div className="text-xl font-semibold text-foreground">{count}</div>
            <div className="text-xs text-muted-foreground">{severity}</div>
          </div>
        </div>
        <SeverityBadge severity={severity} />
      </div>
    </TiltCard>
  );
}

function FilterSelect({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  label: string;
}) {
  return (
    <div className="relative">
      <Filter className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 appearance-none rounded-lg border border-input bg-secondary pl-8 pr-8 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt === "All" ? label : opt}
          </option>
        ))}
      </select>
    </div>
  );
}
