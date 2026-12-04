import { useState } from "react";
import { X, AlertTriangle, Shield, ShieldCheck } from "lucide-react";
import { createIncidentFn } from "@/lib/incident-functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/lib/session";
import { toast } from "sonner";
import type { Incident } from "@/lib/types";

const severities: Incident["severity"][] = ["Critical", "High", "Medium", "Low"];
const priorities = ["P1 — Critical", "P2 — High Impact", "P3 — Medium Impact", "P4 — Low Impact"];
const confLevels = ["Internal — SOC team only", "Restricted — Need-to-know", "Confidential — Executive reporting"];
const sources = ["Manual Report", "SIEM Alert", "EDR Alert", "Threat Feed", "Email Report"];
const mitreTactics = [
  "TA0001 Initial Access",
  "TA0002 Execution",
  "TA0003 Persistence",
  "TA0004 Privilege Escalation",
  "TA0005 Defense Evasion",
  "TA0006 Credential Access",
  "TA0007 Discovery",
  "TA0008 Lateral Movement",
  "TA0009 Collection",
  "TA0010 Exfiltration",
  "TA0011 Command and Control",
];

interface CreateIncidentModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateIncidentModal({ open, onClose }: CreateIncidentModalProps) {
  const queryClient = useQueryClient();
  const auth = useAuth();
  // Standard users can report incidents, but they land in the SOC analyst
  // review queue first — only an analyst's own submission goes straight in.
  const requiresReview = auth.user?.role !== "analyst";
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState<Incident["severity"]>("High");
  const [priority, setPriority] = useState("P2 — High Impact");
  const [source, setSource] = useState("Manual Report");
  const [confidentiality, setConfidentiality] = useState("Internal — SOC team only");
  const [affectedSystems, setAffectedSystems] = useState("");
  const [description, setDescription] = useState("");
  const [knownIocCount, setKnownIocCount] = useState(0);
  const [technique, setTechnique] = useState("TA0001 Initial Access");
  const [assignedTo, setAssignedTo] = useState("Unassigned");

  const create = useMutation({
    mutationFn: (vars: Parameters<typeof createIncidentFn>[0]["data"]) => createIncidentFn({ data: vars }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["review-queue"] });
      toast.success(
        result.pendingReview
          ? "Submitted for SOC analyst review — it will appear once verified."
          : "Incident created."
      );
      onClose();
      reset();
    },
  });

  if (!open) return null;

  const reset = () => {
    setTitle("");
    setSeverity("High");
    setPriority("P2 — High Impact");
    setSource("Manual Report");
    setConfidentiality("Internal — SOC team only");
    setAffectedSystems("");
    setDescription("");
    setKnownIocCount(0);
    setTechnique("TA0001 Initial Access");
    setAssignedTo("Unassigned");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    create.mutate({
      title,
      severity,
      priority,
      source,
      confidentiality,
      affected_systems: affectedSystems,
      description,
      known_ioc_count: knownIocCount,
      technique,
      assigned_to: assignedTo,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 shadow-2xl">
        <div className="flex items-center justify-between border-b border-border/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan/10">
              <Shield className="h-5 w-5 text-cyan" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Create Security Incident</h2>
              <p className="text-xs text-muted-foreground">Fill out the details below to log a new incident.</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-muted-foreground hover:bg-secondary">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5">
          {requiresReview && (
            <div className="mb-5 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-sm text-amber-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Your account reports incidents for review. A SOC analyst will verify this before it's added to
                the incident database.
              </span>
            </div>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Incident Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Suspicious lateral movement on DMZ-01"
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as Incident["severity"])}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {severities.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {priorities.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {sources.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">MITRE ATT&CK Tactic</label>
              <select
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {mitreTactics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Affected Systems</label>
              <input
                value={affectedSystems}
                onChange={(e) => setAffectedSystems(e.target.value)}
                placeholder="e.g., DMZ-01, WS-204"
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Assigned To</label>
              <input
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="Analyst name"
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Confidentiality</label>
              <select
                value={confidentiality}
                onChange={(e) => setConfidentiality(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              >
                {confLevels.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Known IOC Count</label>
              <input
                type="number"
                min={0}
                value={knownIocCount}
                onChange={(e) => setKnownIocCount(parseInt(e.target.value) || 0)}
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-medium text-muted-foreground">Description</label>
              <textarea
                required
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the observed behavior, initial indicators, and any actions taken..."
                className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
              />
            </div>
          </div>

          {create.isError && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {create.error?.message || "Failed to create incident."}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2 border-t border-border/60 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={create.isPending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {create.isPending
                ? requiresReview
                  ? "Submitting..."
                  : "Creating..."
                : requiresReview
                  ? "Submit for Review"
                  : "Create Incident"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
