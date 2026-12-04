import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Zap, CheckCircle2, Loader2, ShieldCheck, History } from "lucide-react";
import { toast } from "sonner";
import { getPlaybook } from "@/lib/intelligence/playbooks";
import { executePlaybookActionFn, getPlaybookExecutionsFn } from "@/lib/playbook-functions";
import { useAuth } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { Technique } from "@/lib/types";

interface PlaybookPanelProps {
  incidentId: string;
  techniques: Technique[];
}

export function PlaybookPanel({ incidentId, techniques }: PlaybookPanelProps) {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const canExecute = auth.can("incidents.status");
  const [runningActionId, setRunningActionId] = useState<string | null>(null);

  const playbooks = techniques.map((t) => getPlaybook(t.id)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  const history = useQuery({
    queryKey: ["playbook-executions", incidentId],
    queryFn: () => getPlaybookExecutionsFn({ data: { incidentId } }),
  });

  const execute = useMutation({
    mutationFn: (vars: { techniqueId: string; actionId: string }) =>
      executePlaybookActionFn({ data: { incidentId, ...vars } }),
    onMutate: (vars) => setRunningActionId(vars.actionId),
    onSuccess: (result) => {
      toast.success("Playbook action executed", { description: result.note });
      queryClient.invalidateQueries({ queryKey: ["playbook-executions", incidentId] });
    },
    onError: (err: Error) => {
      toast.error("Could not execute action", { description: err.message });
    },
    onSettled: () => setRunningActionId(null),
  });

  const executedActionIds = new Set((history.data ?? []).map((h) => `${h.technique_id}:${h.action_id}`));

  if (playbooks.length === 0) {
    return (
      <div className="flex flex-col items-center py-10 text-center">
        <Zap className="h-8 w-8 text-muted-foreground/50" />
        <p className="mt-3 text-sm text-muted-foreground">
          No response playbook is defined for this incident's mapped MITRE technique(s) yet.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-cyan/20 bg-cyan/5 p-4">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-cyan" />
          <span className="text-sm font-semibold text-cyan">Automated Response Playbooks</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          One-click actions mapped to this incident's MITRE ATT&CK techniques. Paging and blocklist actions are
          real; host isolation, credential reset, and email quarantine are simulated until connected to a live
          EDR/IAM/mail gateway.
        </p>
      </div>

      {!canExecute && (
        <p className="rounded-lg border border-border/40 bg-secondary/30 p-3 text-xs text-muted-foreground">
          Only SOC Analysts can execute playbook actions. You can still view the playbook and execution history below.
        </p>
      )}

      {playbooks.map((playbook) => (
        <div key={playbook.techniqueId} className="rounded-lg border border-border/40 p-3">
          <p className="text-sm font-semibold text-foreground">
            {playbook.techniqueId} — {playbook.name}
          </p>
          <ul className="mt-2 space-y-2">
            {playbook.actions.map((action) => {
              const key = `${playbook.techniqueId}:${action.id}`;
              const alreadyExecuted = executedActionIds.has(key);
              const isRunning = runningActionId === action.id && execute.isPending;
              return (
                <li
                  key={action.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border/30 bg-secondary/20 p-2.5"
                >
                  <div>
                    <p className="text-sm text-foreground">{action.label}</p>
                    <p className="text-xs text-muted-foreground">{action.description}</p>
                  </div>
                  <button
                    onClick={() => execute.mutate({ techniqueId: playbook.techniqueId, actionId: action.id })}
                    disabled={!canExecute || execute.isPending}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50",
                      alreadyExecuted
                        ? "border-low/30 bg-low/10 text-low"
                        : "border-cyan/30 bg-cyan/10 text-cyan hover:bg-cyan/15",
                    )}
                  >
                    {isRunning ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : alreadyExecuted ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <Zap className="h-3.5 w-3.5" />
                    )}
                    {alreadyExecuted ? "Run again" : "Execute"}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="rounded-lg border border-border/40 p-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <History className="h-4 w-4 text-muted-foreground" />
          Execution History
        </div>
        {history.isLoading ? (
          <p className="mt-2 text-xs text-muted-foreground">Loading...</p>
        ) : (history.data ?? []).length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">No actions executed yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {(history.data ?? []).map((h) => (
              <li key={h.id} className="flex items-start gap-2 text-xs">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-low" />
                <div>
                  <p className="text-foreground">
                    {h.action_label} <span className="text-muted-foreground">by {h.executed_by}</span>
                  </p>
                  <p className="text-muted-foreground">
                    {(h.result as { note?: string })?.note ?? ""} · {new Date(h.executed_at).toLocaleString()}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
