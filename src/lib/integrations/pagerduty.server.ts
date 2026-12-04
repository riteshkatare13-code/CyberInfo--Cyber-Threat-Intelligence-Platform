// Real escalation via PagerDuty's Events API v2
// (https://events.pagerduty.com/v2/enqueue) — actually pages a human, not
// just a dashboard badge. Optional: no-ops cleanly if PAGERDUTY_ROUTING_KEY
// isn't configured, same pattern as NVD_API_KEY elsewhere in this app.
import { cleanEnv } from "@/lib/env";

const PAGERDUTY_EVENTS_ENDPOINT = "https://events.pagerduty.com/v2/enqueue";

export type PagerDutySeverity = "critical" | "error" | "warning" | "info";

export interface PageOnCallInput {
  /** Short, human-readable summary — shown as the PagerDuty alert title. */
  summary: string;
  severity: PagerDutySeverity;
  /** A stable key (e.g. the incident ID) lets a later call resolve/dedupe the same alert. */
  dedupKey?: string;
  /** Extra structured context shown in the PagerDuty incident's custom details. */
  customDetails?: Record<string, unknown>;
}

export interface PageOnCallResult {
  paged: boolean;
  reason?: string;
  dedupKey?: string;
}

/**
 * Triggers a real PagerDuty alert via the Events API v2. Returns
 * `{ paged: false, reason: "not_configured" }` (never throws) when no
 * routing key is set, so callers can call this unconditionally.
 */
export async function pageOnCall(input: PageOnCallInput): Promise<PageOnCallResult> {
  const routingKey = cleanEnv("PAGERDUTY_ROUTING_KEY") ?? cleanEnv("PAGERDUTY_INTEGRATION_KEY");
  if (!routingKey) {
    return { paged: false, reason: "PAGERDUTY_ROUTING_KEY is not configured" };
  }

  try {
    const res = await fetch(PAGERDUTY_EVENTS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        routing_key: routingKey,
        event_action: "trigger",
        dedup_key: input.dedupKey,
        payload: {
          summary: input.summary,
          source: "CyberInfo SOC Platform",
          severity: input.severity,
          timestamp: new Date().toISOString(),
          component: "AI/NLP Risk Assessment",
          class: "automated-escalation",
          custom_details: input.customDetails,
        },
      }),
    });

    const body = (await res.json().catch(() => ({}))) as { status?: string; dedup_key?: string; message?: string };
    if (!res.ok || body.status !== "success") {
      console.warn("[pagerduty] event was not accepted:", res.status, body);
      return { paged: false, reason: body.message ?? `PagerDuty returned ${res.status}` };
    }
    return { paged: true, dedupKey: body.dedup_key };
  } catch (err) {
    console.warn("[pagerduty] failed to reach Events API:", err);
    return { paged: false, reason: err instanceof Error ? err.message : "Network error" };
  }
}

/** Resolves a previously-triggered alert (e.g. once an incident is closed). */
export async function resolvePage(dedupKey: string): Promise<PageOnCallResult> {
  const routingKey = cleanEnv("PAGERDUTY_ROUTING_KEY") ?? cleanEnv("PAGERDUTY_INTEGRATION_KEY");
  if (!routingKey) return { paged: false, reason: "PAGERDUTY_ROUTING_KEY is not configured" };

  try {
    const res = await fetch(PAGERDUTY_EVENTS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ routing_key: routingKey, event_action: "resolve", dedup_key: dedupKey }),
    });
    const body = (await res.json().catch(() => ({}))) as { status?: string; message?: string };
    if (!res.ok || body.status !== "success") {
      return { paged: false, reason: body.message ?? `PagerDuty returned ${res.status}` };
    }
    return { paged: true, dedupKey };
  } catch (err) {
    return { paged: false, reason: err instanceof Error ? err.message : "Network error" };
  }
}
