import { createServerFn } from "@tanstack/react-start";

/**
 * Triggers a live sync against CVE.org (via the NVD CVE API) and the Rapid7
 * blog RSS feed. New CVEs and posts are upserted into Supabase, and anything
 * Critical/High severity (or actively exploited) automatically opens a
 * correlated incident. Gated behind `correlation.view` since it's a
 * SOC-analyst action that changes shared data.
 */
export const syncExternalFeedsFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { syncExternalFeeds } = await import("./external-feeds.server");
  return syncExternalFeeds();
});

export const getFeedSyncStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { getFeedSyncStatus } = await import("./external-feeds.server");
  return getFeedSyncStatus();
});

/**
 * Imports ONE batch (up to ~2000 records) of the full historical CVE
 * catalogue from NVD, resuming from wherever the last call left off. The
 * client calls this repeatedly with a short delay to walk through all
 * ~280k+ CVEs without hitting NVD's rate limit or timing out a single request.
 */
export const runCveBackfillBatchFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { runCveBackfillBatch } = await import("./external-feeds.server");
  return runCveBackfillBatch();
});

export const getBackfillProgressFn = createServerFn({ method: "GET" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { getBackfillProgress } = await import("./external-feeds.server");
  return getBackfillProgress();
});

export const resetBackfillProgressFn = createServerFn({ method: "POST" }).handler(async () => {
  const { requirePermission } = await import("./session.server");
  await requirePermission("correlation.view");
  const { resetBackfillProgress } = await import("./external-feeds.server");
  await resetBackfillProgress();
  return { success: true as const };
});
