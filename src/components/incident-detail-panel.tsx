import { useState } from "react";
import { X, Clock, User, Shield, FileText, AlertCircle, CheckCircle2, Sparkles, Lock, Zap } from "lucide-react";
import { PlaybookPanel } from "./playbook-panel";
import { SeverityBadge } from "./severity-badge";
import { StatusBadge } from "./status-badge";
import { getIncidentFn, updateIncidentStatusFn, assignIncidentFn, analyzeIncidentFn } from "@/lib/incident-functions";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/session";
import { toast } from "sonner";

interface IncidentDetailPanelProps {
  incidentId: string | null;
  onClose: () => void;
}

const statuses = ["New", "Triaging", "In Progress", "Contained", "Resolved", "Closed"];
const analysts = ["Marcus Aldridge", "Fatima Al-Rashid", "Tomás Herrera", "Priya Nair", "Diana Okonkwo", "Unassigned"];

export function IncidentDetailPanel({ incidentId, onClose }: IncidentDetailPanelProps) {
  const queryClient = useQueryClient();
  const auth = useAuth();
  const canManage = auth.can("incidents.status");
  const [activeTab, setActiveTab] = useState<"overview" | "timeline" | "recommendations" | "response">("overview");

  const { data: incident, isLoading } = useQuery({
    queryKey: ["incident", incidentId],
    queryFn: () => getIncidentFn({ data: { id: incidentId! } }),
    enabled: !!incidentId,
  });

  const updateStatus = useMutation({
    mutationFn: (vars: { id: string; status: string; actor: string }) =>
      updateIncidentStatusFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
    },
  });

  const assign = useMutation({
    mutationFn: (vars: { id: string; analystName: string }) => assignIncidentFn({ data: vars }),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
    },
  });

  const analyze = useMutation({
    mutationFn: (id: string) => analyzeIncidentFn({ data: { id } }),
    onSuccess: () => {
      toast.success("AI analysis complete", {
        description: "Entities, MITRE mapping, risk assessment and correlation refreshed.",
      });
      queryClient.invalidateQueries({ queryKey: ["incident", incidentId] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
    },
    onError: (err: Error) => {
      toast.error("AI analysis failed", { description: err.message });
    },
  });


  if (!incidentId) return null;

  return (
    <div
      className={cn(
        "fixed inset-y-0 right-0 z-50 w-full transform border-l border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 shadow-2xl transition-transform duration-300 ease-in-out sm:w-[480px] lg:w-[560px]",
        incidentId ? "translate-x-0" : "translate-x-full"
      )}
    >
      <div className="flex h-full flex-col">
        {isLoading || !incident ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Loading incident details...
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between border-b border-border/60 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={incident.severity} />
                  <StatusBadge status={incident.status} />
                </div>
                <h2 className="mt-2 text-lg font-semibold text-foreground">{incident.title}</h2>
                <p className="text-sm text-cyan">{incident.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => analyze.mutate(incident.id)}
                  disabled={analyze.isPending}
                  title="Re-run the AI/NLP pipeline: entity extraction, MITRE mapping, risk assessment, correlation"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan/30 bg-cyan/10 px-3 py-2 text-xs font-medium text-cyan transition-colors hover:bg-cyan/15 disabled:opacity-50"
                >
                  <Sparkles className={cn("h-3.5 w-3.5", analyze.isPending && "animate-pulse")} />
                  {analyze.isPending ? "Analyzing..." : "Run AI Analysis"}
                </button>
                <button onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="flex gap-2 border-b border-border/60 pb-1">
                {[
                  { id: "overview", label: "Overview", icon: FileText },
                  { id: "timeline", label: "Timeline", icon: Clock },
                  { id: "recommendations", label: "AI Recommendations", icon: Sparkles },
                  { id: "response", label: "Response Playbook", icon: Zap },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as typeof activeTab)}
                    className={cn(
                      "flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                      activeTab === tab.id
                        ? "border-cyan text-cyan"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <tab.icon className="h-4 w-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="mt-5">
                {activeTab === "overview" && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 gap-4">
                      <DetailField label="Source" value={incident.source} />
                      <DetailField label="Category" value={incident.category} />
                      <DetailField label="Risk Score" value={incident.risk_score.toString()} />
                      <DetailField label="Priority" value={incident.priority} />
                      <DetailField label="Confidentiality" value={incident.confidentiality} />
                      <DetailField label="Known IOCs" value={incident.known_ioc_count?.toString() || "0"} />
                      <DetailField label="Reported By" value={incident.reported_by} />
                      <DetailField label="Affected Systems" value={incident.affected_systems} />
                    </div>

                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Assigned To</label>
                      <div className="mt-1.5 flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan/10 text-xs font-semibold text-cyan">
                          {incident.assigned_to
                            ?.split(" ")
                            .map((n) => n[0])
                            .join("")
                            .toUpperCase()
                            .slice(0, 2) || "UN"}
                        </div>
                        {canManage ? (
                          <select
                            value={incident.assigned_to || "Unassigned"}
                            onChange={(e) => assign.mutate({ id: incident.id, analystName: e.target.value })}
                            className="rounded-lg border border-input bg-secondary px-3 py-1.5 text-sm text-foreground focus:border-ring focus:outline-none"
                          >
                            {analysts.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm text-foreground">{incident.assigned_to || "Unassigned"}</span>
                        )}

                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-medium text-muted-foreground">Description</label>
                      <p className="mt-1.5 text-sm leading-relaxed text-foreground">{incident.description}</p>
                    </div>

                    {incident.techniques && incident.techniques.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">MITRE ATT&CK Techniques</label>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {incident.techniques.map((t) => (
                            <span
                              key={t.id}
                              className="inline-flex items-center rounded-md bg-cyan/10 px-2.5 py-1 text-xs font-medium text-cyan"
                            >
                              {t.id} — {t.name}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {incident.iocs && incident.iocs.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Indicators of Compromise</label>
                        <div className="mt-2 space-y-1.5">
                          {incident.iocs.slice(0, 6).map((ioc, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/50 px-3 py-2"
                            >
                              <span className="text-xs font-medium text-muted-foreground uppercase">{ioc.type}</span>
                              <span className="font-mono text-sm text-foreground">{ioc.value}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(() => {
                      const byType = incident.entities?.byType;
                      const entityGroups = byType
                        ? (Object.entries(byType) as [string, string[] | undefined][]).filter(
                            ([, values]) => values && values.length > 0,
                          )
                        : [];
                      return entityGroups.length > 0 ? (
                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <Sparkles className="h-3.5 w-3.5 text-cyan" />
                            AI-Extracted Entities
                          </label>
                          <div className="mt-2 space-y-2">
                            {entityGroups.map(([type, values]) => (
                              <div key={type} className="flex flex-wrap items-center gap-1.5">
                                <span className="w-24 shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                  {type.replace("_", " ")}
                                </span>
                                {values!.map((v) => (
                                  <span
                                    key={v}
                                    className="rounded-md bg-secondary px-2 py-0.5 font-mono text-xs text-foreground"
                                  >
                                    {v}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null;
                    })()}

                    {incident.risk_assessment?.riskLevel && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">AI Risk Assessment</label>
                        <div className="mt-2 rounded-lg border border-border/40 bg-secondary/30 p-3">
                          <div className="flex flex-wrap gap-4 text-sm">
                            <span>
                              Impact: <strong className="text-foreground">{incident.risk_assessment.impact}</strong>
                            </span>
                            <span>
                              Likelihood:{" "}
                              <strong className="text-foreground">{incident.risk_assessment.likelihood}</strong>
                            </span>
                            <span>
                              Risk level:{" "}
                              <strong className="text-foreground">{incident.risk_assessment.riskLevel}</strong>
                            </span>
                          </div>
                          {incident.risk_assessment.factors && incident.risk_assessment.factors.length > 0 && (
                            <ul className="mt-2 space-y-1 border-t border-border/40 pt-2">
                              {incident.risk_assessment.factors.map((f, i) => (
                                <li key={i} className="flex items-center justify-between text-xs text-muted-foreground">
                                  <span>{f.label}</span>
                                  <span className="font-mono text-foreground">+{f.points}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    )}

                    {incident.similar_incidents && incident.similar_incidents.length > 0 && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Similar Historical Incidents</label>
                        <div className="mt-2 space-y-1.5">
                          {incident.similar_incidents.map((s) => (
                            <div
                              key={s.incident_id}
                              className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/50 px-3 py-2 text-sm"
                            >
                              <span className="text-foreground">
                                {s.incident_id} — {s.title}
                              </span>
                              <span className="font-mono text-xs text-cyan">{Math.round(s.similarity * 100)}% similar</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}


                    {canManage ? (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground">Update Status</label>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {statuses.map((status) => (
                            <button
                              key={status}
                              onClick={() =>
                                updateStatus.mutate({
                                  id: incident.id,
                                  status,
                                  actor: auth.user?.name ?? "SOC Analyst",
                                })
                              }
                              disabled={incident.status === status || updateStatus.isPending}
                              className={cn(
                                "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                                incident.status === status
                                  ? "border-cyan bg-cyan/10 text-cyan"
                                  : "border-border bg-card text-foreground hover:bg-secondary"
                              )}
                            >
                              {status}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-border/40 bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" />
                        Status changes and assignment are restricted to SOC analysts.
                      </div>
                    )}

                  </div>
                )}

                {activeTab === "timeline" && (
                  <div className="space-y-4">
                    {incident.timeline?.map((event, idx) => (
                      <div key={idx} className="relative pl-6">
                        <div className="absolute left-0 top-1 h-3 w-3 rounded-full border-2 border-cyan bg-card" />
                        {idx !== (incident.timeline?.length || 0) - 1 && (
                          <div className="absolute left-[5px] top-4 h-full w-0.5 bg-border" />
                        )}
                        <div className="pb-1">
                          <p className="text-xs text-muted-foreground">{new Date(event.timestamp).toLocaleString()}</p>
                          <p className="text-sm font-medium text-foreground">{event.action}</p>
                          <p className="text-xs text-muted-foreground">
                            by {event.actor} — {event.details}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === "recommendations" && (
                  <div className="space-y-4">
                    <div className="rounded-lg border border-cyan/20 bg-cyan/5 p-4">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-cyan" />
                        <span className="text-sm font-semibold text-cyan">AI Remediation Recommendations</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Generated by the CyberInfo AI engine based on severity, MITRE mapping, and historical incidents.
                      </p>
                    </div>
                    <ul className="space-y-3">
                      {(incident.recommendations || []).map((rec, idx) => {
                        const text = typeof rec === "string" ? rec : rec.description || rec.technique || "";
                        return (
                          <li key={idx} className="flex gap-3 rounded-lg border border-border/40 bg-secondary/30 p-3">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan" />
                            <span className="text-sm text-foreground">{text}</span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="rounded-lg border border-high/20 bg-high/5 p-3">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 text-high" />
                        <p className="text-xs text-foreground">
                          <span className="font-semibold">Suggested next step:</span>{" "}
                          {incident.severity === "Critical" || incident.severity === "High"
                            ? "Escalate to the incident commander and begin containment within 15 minutes."
                            : "Validate IOCs against threat feeds and update detection rules before the next shift handover."}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "response" && (
                  <PlaybookPanel incidentId={incident.id} techniques={incident.techniques ?? []} />
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function DetailField({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="mt-1 flex items-center gap-2">
        <Shield className="h-3.5 w-3.5 text-cyan" />
        <p className="text-sm text-foreground">{value || "—"}</p>
      </div>
    </div>
  );
}
