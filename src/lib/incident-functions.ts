import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const listIncidentsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("incidents.view");
  const { dbListIncidents } = await import("./incidents.server");
  return dbListIncidents();
});

export const getIncidentFn = createServerFn({ method: "GET" })
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.view");
    const { dbGetIncident } = await import("./incidents.server");
    const incident = await dbGetIncident(data.id);
    if (!incident) throw new Error("Incident not found");
    return incident;
  });

/** Analyst-only. Permanently deletes an incident. */
export const deleteIncidentFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.delete");
    const { dbDeleteIncident } = await import("./incidents.server");
    await dbDeleteIncident(data.id);
    return { success: true as const };
  });

/**
 * Creates an incident from an uploaded PDF or a URL (vendor advisory, blog
 * post, news article) instead of a hand-typed description. Text is
 * extracted, the incident is created, and the full AI/NLP pipeline
 * (entities, MITRE mapping, risk assessment, historical correlation,
 * mitigations) runs on it immediately — same as any other incident.
 */
export const createIncidentFromDocumentFn = createServerFn({ method: "POST" })
  .validator(
    z.discriminatedUnion("mode", [
      z.object({
        mode: z.literal("pdf"),
        filename: z.string().min(1).max(255).regex(/\.pdf$/i, "Only .pdf files can be submitted."),
        base64: z.string().min(8).max(21_000_000).regex(/^[A-Za-z0-9+/]+=*$/, "Invalid file encoding."),
      }),
      z.object({ mode: z.literal("url"), url: z.string().trim().url("Enter a valid URL.").max(2000).regex(/^https?:\/\//i, "Only http:// and https:// URLs are supported.") }),
    ]),
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const analyst = await requirePermission("incidents.create");
    // A standard user's report goes to the SOC analyst review queue first;
    // only an analyst's own upload is admitted to the incident set directly.
    const pendingReview = analyst.role !== "analyst";

    const { extractPdfText, extractUrlText, validatePdfBytes, validateTargetUrl } =
      await import("./intelligence/document-extraction.server");

    // Step 3 security gate: validate the raw source before extraction/network access.
    if (data.mode === "url") {
      const urlCheck = await validateTargetUrl(data.url);
      if (!urlCheck.allowed) {
        throw new Error(`Validation failed: ${urlCheck.error}`);
      }
    }

    if (data.mode === "pdf") {
      const fileBuffer = Buffer.from(data.base64, "base64");
      const pdfCheck = validatePdfBytes(fileBuffer);
      if (!pdfCheck.valid) {
        throw new Error(`Validation failed: ${pdfCheck.error}`);
      }
    }

    const doc =
      data.mode === "pdf" ? await extractPdfText(data.base64, data.filename) : await extractUrlText(data.url);

    // Reject anything that doesn't actually look like a cybersecurity
    // incident report — a resume, a recipe, an unrelated news article,
    // etc. — before it ever becomes a row in cyber_incidents.
    const { validateIncidentReport } = await import("./intelligence/report-validation.server");
    const verdict = await validateIncidentReport(doc.text, doc.title);
    if (!verdict.valid) {
      console.warn(
        `[incident-functions] Rejected ${data.mode} submission from ${analyst.name}: ${verdict.reason}`,
        verdict.signal,
      );
      throw new Error(
        verdict.reason ??
          "This document doesn't appear to describe a cybersecurity incident, breach, attack, or vulnerability.",
      );
    }

    const { dbCreateIncident } = await import("./incidents.server");
    const incident = await dbCreateIncident({
      title: doc.title,
      severity: "Medium",
      status: pendingReview ? "Pending Verification" : "New",
      source: data.mode === "pdf" ? "Uploaded PDF Report" : `Uploaded URL Report (${data.url})`,
      reference_url: data.mode === "url" ? data.url : undefined,
      confidentiality: "Internal — SOC team only",
      description: doc.text,
      known_ioc_count: 0,
      validation_score: verdict.score,
      indicators: verdict.matchedIndicators,
      reporter: analyst.name,
    });

    try {
      const { runIncidentIntelligence } = await import("./intelligence/pipeline.server");
      const analyzed = await runIncidentIntelligence(incident.id);
      return {
        incident: {
          ...incident,
          entities: analyzed.entities.byType,
          techniques: analyzed.techniques,
          similar_incidents: analyzed.similarIncidents,
          recommendations: analyzed.recommendations,
          risk_assessment: analyzed.risk,
        },
        extractedChars: doc.text.length,
        pendingReview,
      };
    } catch (err) {
      console.warn(`[intelligence] pipeline failed for uploaded-document incident ${incident.id}:`, err);
      return { incident, extractedChars: doc.text.length, pendingReview };
    }
  });

export const createIncidentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      title: z.string().min(1).max(300),
      severity: z.string().max(50),
      status: z.string().max(50).default("New"),
      source: z.string().max(120).default("Manual Report"),
      priority: z.string().max(120).default("P3 — Medium Impact"),
      confidentiality: z.string().max(120).default("Internal — SOC team only"),
      affected_systems: z.string().max(500).optional(),
      description: z.string().min(1).max(5000),
      known_ioc_count: z.number().int().min(0).max(100000).default(0),
      technique: z.string().max(120).optional(),
      assigned_to: z.string().max(120).optional(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const analyst = await requirePermission("incidents.create");
    // A standard user's report goes to the SOC analyst review queue first —
    // it only enters the operational incident set once an analyst approves
    // it (see verifyIncidentFn). Client-chosen status is ignored in that
    // case; only an analyst's own submission uses the status they picked.
    const pendingReview = analyst.role !== "analyst";
    const { dbCreateIncident } = await import("./incidents.server");
    // Attribution comes from the verified session, never from client input.
    const incident = await dbCreateIncident({
      ...data,
      status: pendingReview ? "Pending Verification" : data.status,
      reporter: analyst.name,
    });

    // Run the AI/NLP pipeline (entity extraction, MITRE mapping, risk
    // assessment, correlation, mitigations) immediately after creation, so
    // an analyst reviewing the queue already has enriched context. Never
    // let a pipeline failure block incident creation itself — the incident
    // is already saved; analysis can always be re-run manually.
    try {
      const { runIncidentIntelligence } = await import("./intelligence/pipeline.server");
      const analyzed = await runIncidentIntelligence(incident.id);
      return {
        ...incident,
        entities: analyzed.entities.byType,
        techniques: analyzed.techniques,
        similar_incidents: analyzed.similarIncidents,
        recommendations: analyzed.recommendations,
        pendingReview,
      };
    } catch (err) {
      console.warn(`[intelligence] pipeline failed for new incident ${incident.id}:`, err);
      return { ...incident, pendingReview };
    }
  });

/** Re-runs the AI/NLP pipeline on an existing incident (entity extraction,
 * MITRE mapping, risk assessment, correlation, mitigations). Available to
 * anyone who can view incidents — it only enriches the incident itself. */
export const analyzeIncidentFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.view");
    const { runIncidentIntelligence } = await import("./intelligence/pipeline.server");
    return runIncidentIntelligence(data.id);
  });

export const updateIncidentStatusFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      status: z.string().min(1).max(50),
      actor: z.string().max(120).default("System"),
    })
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const analyst = await requirePermission("incidents.status");
    const { dbUpdateStatus } = await import("./incidents.server");
    // The acting analyst comes from the verified session, not from client input.
    return dbUpdateStatus(data.id, data.status, analyst.name);
  });

export const assignIncidentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      analystName: z.string().min(1).max(120),
    })
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.assign");
    const { dbAssignIncident } = await import("./incidents.server");
    return dbAssignIncident(data.id, data.analystName);
  });

export const getStatsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("incidents.view");
  const { dbListIncidents, statsFrom } = await import("./incidents.server");
  return statsFrom(await dbListIncidents());
});

export const getFeedsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requireSessionUser } = await import("./session.server");
  await requireSessionUser();
  const { getFeeds } = await import("./data");
  return getFeeds();
});

export const getCorrelationsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { getCorrelations } = await import("./data");
  return getCorrelations();
});

export const searchIncidentsFn = createServerFn({ method: "GET" })
  .validator(z.object({ query: z.string().max(200).default("") }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("incidents.view");
    const { dbSearchIncidents } = await import("./incidents.server");
    return dbSearchIncidents(data.query);
  });

export const getNotificationsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("notifications.view");
  const { getNotifications } = await import("./data");
  return getNotifications();
});

export const getUnreadCountFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("notifications.view");
  const { getUnreadNotificationCount } = await import("./data");
  return getUnreadNotificationCount();
});

export const markNotificationReadFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("notifications.view");
    const { markNotificationRead } = await import("./data");
    return markNotificationRead(data.id);
  });

export const markAllNotificationsReadFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("notifications.view");
  const { markAllNotificationsRead } = await import("./data");
  await markAllNotificationsRead();
  return { success: true };
});

/** SOC-analyst-only review queue: standard-user-submitted incidents
 * awaiting verification, plus previously rejected ones. */
export const listReviewQueueFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("incidents.verify");
  const { dbListReviewQueue } = await import("./incidents.server");
  return dbListReviewQueue();
});

/** SOC-analyst-only. Approves or rejects a standard user's submitted
 * incident. Approving admits it into the normal incident set; rejecting
 * keeps it out permanently while preserving the record for audit. */
export const verifyIncidentFn = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1).max(64),
      action: z.enum(["approve", "reject"]),
      status: z.string().max(50).optional(),
      note: z.string().max(500).optional(),
    })
  )
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    const analyst = await requirePermission("incidents.verify");
    const { dbVerifyIncident } = await import("./incidents.server");
    return dbVerifyIncident(data.id, data.action, analyst.name, {
      status: data.status,
      note: data.note,
    });
  });

/** Incidents uploaded by the signed-in analyst. */
export const listMyIncidentsFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  const user = await requirePermission("incidents.view");
  const { dbListIncidentsByReporter } = await import("./incidents.server");
  return dbListIncidentsByReporter(user.name);
});

/** Runs the correlation engine on demand — SOC analysts only. */
export const correlateIncidentFn = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1).max(64) }))
  .handler(async ({ data }) => {
    const { requirePermission } = await import("./session.server");
    await requirePermission("correlation.view");
    const { dbCorrelateIncident } = await import("./incidents.server");
    return dbCorrelateIncident(data.id);
  });
