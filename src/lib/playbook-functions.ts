import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/**
 * Executes one playbook action step. Analyst-only (gated by
 * `incidents.status`, the same permission used elsewhere for taking action
 * on incidents). Real for page_oncall (PagerDuty) and block_indicators
 * (points at the live public blocklist feed); honestly labeled as
 * simulated for anything requiring a live EDR/IAM/mail-gateway integration
 * this app doesn't have yet.
 */
export const executePlaybookActionFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      incidentId: z.string().min(1).max(64),
      techniqueId: z.string().min(1).max(20),
      actionId: z.string().min(1).max(50),
    }),
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const analyst = await requirePermission("incidents.status");

    const { getPlaybook } = await import("./intelligence/playbooks");
    const playbook = getPlaybook(data.techniqueId);
    const action = playbook?.actions.find((a) => a.id === data.actionId);
    if (!action) throw new Error("Unknown playbook action.");

    const { dbGetIncident } = await import("./incidents.server");
    const incident = await dbGetIncident(data.incidentId);
    if (!incident) throw new Error("Incident not found.");

    let note: string;
    let resultDetail: Record<string, unknown> = {};

    if (action.actionType === "page_oncall") {
      const { pageOnCall } = await import("./integrations/pagerduty.server");
      const result = await pageOnCall({
        summary: `[Playbook: ${playbook!.name}] ${action.label} — ${incident.title}`,
        severity: "critical",
        dedupKey: `${data.incidentId}-${data.actionId}`,
        customDetails: { incident_id: data.incidentId, technique_id: data.techniqueId, action: action.label },
      });
      resultDetail = { ...result };
      note = result.paged
        ? "Real PagerDuty alert triggered — on-call has been paged."
        : `Not paged: ${result.reason} (set PAGERDUTY_ROUTING_KEY to enable real paging).`;
    } else if (action.actionType === "block_indicators") {
      note =
        "Indicators extracted from this incident are already live on the public blocklist feed (/api/blocklist.json) for firewall/EDR/DNS-sinkhole enforcement.";
    } else {
      // Simulated — this app isn't wired to a live EDR/IAM/mail gateway yet.
      note = `[Simulated] ${action.description} Connect a real EDR/IAM/mail-gateway integration to make this a live action.`;
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = `PB-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const { error } = await supabaseAdmin.from("playbook_executions").insert({
      id,
      incident_id: data.incidentId,
      technique_id: data.techniqueId,
      action_id: data.actionId,
      action_label: action.label,
      status: "completed",
      result: { note, ...resultDetail } as unknown as never,
      executed_by: analyst.name,
    });
    if (error) throw new Error(error.message);

    const { createNotification } = await import("./data");
    createNotification(
      `Playbook action executed: ${action.label}`,
      `${note} (Incident ${data.incidentId}, executed by ${analyst.name})`,
      "info",
    ).catch(() => {});

    return { success: true as const, note };
  });

export const getPlaybookExecutionsFn = createServerFn({ method: "GET" })
  .validator(z.object({ incidentId: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.view");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("playbook_executions")
      .select("*")
      .eq("incident_id", data.incidentId)
      .order("executed_at", { ascending: false });
    if (error) throw new Error(error.message);
    return rows ?? [];
  });
