import type { Incident, User, Correlation, FeedEntry, Notification } from "./types";
import { normalizeRole, type AppRole } from "./roles";
import { hashPassword } from "./password";


import incidentsSeed from "../data/incidents.json";
import realIncidentsSeed from "../data/real_incidents.json";
import globalIncidentsSeed from "../data/global_incidents.json";
import kevFeedSeed from "../data/kev_feed.json";

// Initialize in-memory data stores with seed data.
// Real-world incidents (CSIS Significant Cyber Incidents timeline) are merged with
// the internal SOC incident log so the platform shows verifiable, real events.
let incidents: Incident[] = JSON.parse(
  JSON.stringify([...globalIncidentsSeed, ...realIncidentsSeed, ...incidentsSeed]),
) as Incident[];
let users: User[] = [];

// NOTE: Login no longer uses this in-memory directory — authentication is
// handled by Supabase Auth (see src/lib/auth.ts). This `users` array now
// exists purely as the "team directory" shown on the Users admin page, and
// starts empty until an analyst adds teammates via addUser().


const mitreTactics = [
  { id: "TA0001", name: "Initial Access" },
  { id: "TA0002", name: "Execution" },
  { id: "TA0003", name: "Persistence" },
  { id: "TA0004", name: "Privilege Escalation" },
  { id: "TA0005", name: "Defense Evasion" },
  { id: "TA0006", name: "Credential Access" },
  { id: "TA0007", name: "Discovery" },
  { id: "TA0008", name: "Lateral Movement" },
  { id: "TA0009", name: "Collection" },
  { id: "TA0010", name: "Exfiltration" },
  { id: "TA0011", name: "Command and Control" },
];

const threatSources = [
  "Abuse.ch URLhaus",
  "AlienVault OTX",
  "MISP Community",
  "VirusTotal Feed",
  "Shodan Monitor",
  "Manual Report",
  "SIEM Alert",
  "EDR Alert",
];

const statuses = ["New", "Triaging", "In Progress", "Contained", "Resolved", "Closed"];

const analystNames = [
  { name: "Marcus Aldridge", initials: "MA" },
  { name: "Fatima Al-Rashid", initials: "FA" },
  { name: "Tomás Herrera", initials: "TH" },
  { name: "Priya Nair", initials: "PN" },
  { name: "Diana Okonkwo", initials: "DO" },
];

// Ensure incidents have video-matching fields
incidents = incidents.map((incident) => {
  const copy = { ...incident };
  if (!copy.source) copy.source = "CISA KEV Integration";
  if (!copy.affected_systems) copy.affected_systems = copy.system || "Unknown";
  if (!copy.assigned_to) {
    const analyst = analystNames[Math.floor(Math.random() * analystNames.length)];
    copy.assigned_to = analyst.name;
  }
  if (!copy.priority) copy.priority = severityToPriority(copy.severity);
  if (!copy.confidentiality) copy.confidentiality = "Internal — SOC team only";
  if (!copy.known_ioc_count) copy.known_ioc_count = copy.iocs?.length || 0;
  if (!copy.status) copy.status = "Open";
  return copy;
});

function severityToPriority(severity: string): string {
  switch (severity) {
    case "Critical":
      return "P1 — Critical";
    case "High":
      return "P2 — High Impact";
    case "Medium":
      return "P3 — Medium Impact";
    case "Low":
      return "P4 — Low Impact";
    default:
      return "P3 — Medium Impact";
  }
}

export function getIncidents(): Incident[] {
  return incidents.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
}

export function getIncidentById(id: string): Incident | undefined {
  return incidents.find((i) => i.id === id);
}

export function createIncident(data: Partial<Incident>): Incident {
  const year = new Date().getFullYear();
  const num = (incidents.length + 1).toString().padStart(4, "0");
  const id = `INC-${year}-${num}`;

  const tactic = mitreTactics[Math.floor(Math.random() * mitreTactics.length)];
  const source = data.source || "Manual Report";
  const severity = (data.severity || "Medium") as Incident["severity"];

  const newIncident: Incident = {
    id,
    title: data.title || "Untitled Incident",
    category: data.category || "Unclassified",
    system: data.system || data.affected_systems || "Unknown",
    description: data.description || "",
    iocs: data.iocs || [],
    similar_incidents: [],
    techniques: data.techniques || [{ id: tactic.id, name: tactic.name }],
    risk_score: data.risk_score || 50,
    severity,
    status: data.status || "New",
    reported_by: data.reported_by || "System",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    recommendations: data.recommendations || [
      "Isolate affected systems from the network.",
      "Preserve logs and forensic evidence.",
      "Notify the incident response lead.",
    ],
    timeline: [
      {
        timestamp: new Date().toISOString(),
        action: "Incident Created",
        actor: data.reported_by || "System",
        details: "Initial incident log created via dashboard",
      },
    ],
    source,
    affected_systems: data.affected_systems || data.system || "Unknown",
    assigned_to: data.assigned_to || "Unassigned",
    priority: data.priority || severityToPriority(severity),
    confidentiality: data.confidentiality || "Internal — SOC team only",
    known_ioc_count: data.known_ioc_count || data.iocs?.length || 0,
  };

  incidents.unshift(newIncident);
  return newIncident;
}

export function updateIncidentStatus(id: string, status: string, actor: string): Incident | undefined {
  const incident = incidents.find((i) => i.id === id);
  if (!incident) return undefined;

  incident.status = status;
  incident.updated_at = new Date().toISOString();
  incident.timeline.push({
    timestamp: new Date().toISOString(),
    action: `Status updated to ${status}`,
    actor,
    details: "Status updated via incident detail panel",
  });
  return incident;
}

export function assignIncident(id: string, analystName: string): Incident | undefined {
  const incident = incidents.find((i) => i.id === id);
  if (!incident) return undefined;

  incident.assigned_to = analystName;
  incident.updated_at = new Date().toISOString();
  incident.timeline.push({
    timestamp: new Date().toISOString(),
    action: `Assigned to ${analystName}`,
    actor: analystName,
    details: "Analyst assignment updated",
  });
  return incident;
}

export function getStats(): {
  total: number;
  open: number;
  resolved: number;
  avg_risk: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
} {
  const total = incidents.length;
  const open = incidents.filter((i) => i.status !== "Resolved" && i.status !== "Closed").length;
  const resolved = incidents.filter((i) => i.status === "Resolved" || i.status === "Closed").length;
  const avg_risk = total > 0 ? Math.round(incidents.reduce((sum, i) => sum + (i.risk_score || 0), 0) / total) : 0;
  const critical = incidents.filter((i) => i.severity === "Critical").length;
  const high = incidents.filter((i) => i.severity === "High").length;
  const medium = incidents.filter((i) => i.severity === "Medium").length;
  const low = incidents.filter((i) => i.severity === "Low").length;
  const info = incidents.filter((i) => i.severity === "Info").length;

  return { total, open, resolved, avg_risk, critical, high, medium, low, info };
}

export interface DirectoryUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  initials: string;
}

function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function toDirectoryUser(user: User): DirectoryUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email || `${user.username}@cyberinfo.io`,
    role: normalizeRole(user.role),
    initials: user.initials || initialsOf(user.name),
  };
}

export function getUsers(): DirectoryUser[] {
  return users.map(toDirectoryUser);
}

// NOTE: authenticateUser was removed — login now goes through Supabase Auth
// (see src/lib/auth.ts). The in-memory `users` array below is only the team
// directory shown on the Users admin page.

/** Throws unless the acting user exists and holds the SOC analyst role. */
export function requireAnalyst(actorId: string): DirectoryUser {
  const actor = users.find((u) => u.id === actorId);
  if (!actor || normalizeRole(actor.role) !== "analyst") {
    throw new Error("Forbidden: this action requires SOC analyst privileges.");
  }
  return toDirectoryUser(actor);
}

export async function addUser(input: {
  name: string;
  email: string;
  password: string;
  role: AppRole;
}): Promise<DirectoryUser> {
  if (users.some((u) => u.email === input.email || u.username === input.email)) {
    throw new Error("A user with that email already exists.");
  }
  const user: User = {
    id: `USR-${String(users.length + 200)}`,
    username: input.email,
    email: input.email,
    password_hash: await hashPassword(input.password),
    role: input.role,
    name: input.name,
    initials: initialsOf(input.name),
  };
  users = [...users, user];
  return toDirectoryUser(user);
}

export async function updateUser(
  id: string,
  patch: { name?: string; email?: string; password?: string; role?: AppRole },
): Promise<DirectoryUser> {
  const user = users.find((u) => u.id === id);
  if (!user) throw new Error("User not found.");
  if (patch.name) {
    user.name = patch.name;
    user.initials = initialsOf(patch.name);
  }
  if (patch.email) {
    user.email = patch.email;
    user.username = patch.email;
  }
  if (patch.password) user.password_hash = await hashPassword(patch.password);
  if (patch.role) user.role = patch.role;
  return toDirectoryUser(user);
}


export function deleteUser(id: string): { success: true } {
  const exists = users.some((u) => u.id === id);
  if (!exists) throw new Error("User not found.");
  users = users.filter((u) => u.id !== id);
  return { success: true };
}


export async function getNotifications(): Promise<Notification[]> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("app_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw new Error(error.message);
    return (data ?? []) as Notification[];
  } catch (err) {
    console.warn("[data] could not load notifications:", err);
    return [];
  }
}

export async function markNotificationRead(id: string): Promise<Notification | undefined> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("app_notifications")
    .update({ read: true })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as Notification) ?? undefined;
}

export async function markAllNotificationsRead(): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("app_notifications").update({ read: true }).eq("read", false);
  if (error) throw new Error(error.message);
}

export async function getUnreadNotificationCount(): Promise<number> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await supabaseAdmin
      .from("app_notifications")
      .select("*", { count: "exact", head: true })
      .eq("read", false);
    if (error) throw new Error(error.message);
    return count ?? 0;
  } catch (err) {
    console.warn("[data] could not load unread notification count:", err);
    return 0;
  }
}

/**
 * Creates a real notification from an actual system event — new incidents,
 * critical AI risk findings, completed feed syncs, etc. Never throws: a
 * failed notification write should never break the real action that
 * triggered it.
 */
export async function createNotification(
  title: string,
  message: string,
  type: Notification["type"] = "info",
): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const id = `NOTIF-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const { error } = await supabaseAdmin.from("app_notifications").insert({ id, title, message, type });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.warn("[data] could not create notification:", err);
  }
}

export async function getFeeds(): Promise<FeedEntry[]> {
  // Real entries from the CISA Known Exploited Vulnerabilities catalog,
  // each linked to its authoritative CVE record on cve.org. This is a
  // point-in-time snapshot, so it's merged below with whatever fresh
  // Critical/High CVEs your own live sync + backfill have actually pulled
  // in, so the feed keeps growing with real data instead of staying frozen.
  const kevEntries = (kevFeedSeed as FeedEntry[]).slice();

  let liveEntries: FeedEntry[] = [];
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin
      .from("cve_records")
      .select("cve_id, title, description, severity, cvss, vendor, product, published, reference_url")
      .in("severity", ["Critical", "High"])
      .order("published", { ascending: false })
      .limit(150);
    liveEntries = (data ?? []).map((r) => ({
      id: r.cve_id,
      title: r.title || r.cve_id,
      source: "CVE.org / NVD",
      product: [r.vendor, r.product].filter(Boolean).join(" ") || undefined,
      due: r.published ? new Date(r.published).toISOString().slice(0, 10) : "—",
      dateAdded: r.published ?? undefined,
      cve: r.cve_id,
      description: r.description ?? undefined,
      url: r.reference_url ?? `https://www.cve.org/CVERecord?id=${r.cve_id}`,
      isKev: false,
    }));
  } catch (err) {
    console.warn("[data] could not load live CVE feed entries, showing KEV snapshot only:", err);
  }

  // KEV entries win on conflict — real government-confirmed exploitation
  // status is more authoritative than our own severity heuristic.
  const byCve = new Map<string, FeedEntry>();
  for (const entry of [...kevEntries, ...liveEntries]) {
    const key = entry.cve ?? entry.id;
    if (!byCve.has(key)) byCve.set(key, entry);
  }
  return [...byCve.values()].sort((a, b) => (b.dateAdded ?? "").localeCompare(a.dateAdded ?? ""));
}


/**
 * Real correlations derived from your own incidents — one row per
 * (incident, MITRE technique) pair, for every incident that actually has a
 * technique attached (set manually, or by the AI/NLP pipeline). Confidence
 * uses the AI pipeline's explainable risk score when available, falling
 * back to the incident's manually-set risk score.
 */
export async function getCorrelations(): Promise<Correlation[]> {
  const { dbListIncidents } = await import("./incidents.server");
  const { tacticForTechniqueId, tacticId } = await import("./intelligence/mitre");
  const pool = await dbListIncidents();

  const rows: Correlation[] = [];
  for (const incident of pool) {
    for (const tech of incident.techniques ?? []) {
      if (!tech.id) continue;
      const tacticName = tech.tactic ?? tacticForTechniqueId(tech.id) ?? "Unclassified";
      rows.push({
        id: `CORR-${incident.id}-${tech.id}`,
        threatSource: incident.source || "Manual Report",
        matchedIncident: incident.title,
        incidentId: incident.id,
        mitreTactic: tacticName,
        mitreTacticId: tacticName === "Unclassified" ? tech.id : tacticId(tacticName),
        severity: incident.severity,
        confidence: Math.round(incident.risk_assessment?.score ?? incident.risk_score ?? 50),
      });
    }
  }
  return rows.sort((a, b) => b.confidence - a.confidence);
}

export function searchIncidents(query: string): Incident[] {
  if (!query) return incidents;
  const q = query.toLowerCase();
  return incidents.filter(
    (i) =>
      i.id.toLowerCase().includes(q) ||
      i.title.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) ||
      i.source?.toLowerCase().includes(q) ||
      i.assigned_to?.toLowerCase().includes(q) ||
      i.iocs?.some((ioc) => ioc.value.toLowerCase().includes(q))
  );
}

export function getThreatSources(): string[] {
  return threatSources;
}

export function getStatuses(): string[] {
  return statuses;
}

export function getMitreTactics(): { id: string; name: string }[] {
  return mitreTactics;
}

export function getAnalysts(): { name: string; initials: string }[] {
  return analystNames;
}
