// Role model shared by client and server.
export type AppRole = "analyst" | "user";

export type Permission =
  | "incidents.view"
  | "incidents.create"
  | "incidents.status"
  | "incidents.assign"
  | "incidents.delete"
  | "incidents.verify"
  | "correlation.view"
  | "notifications.view"
  | "reports.view"
  | "settings.edit"
  | "users.manage";

const ROLE_PERMISSIONS: Record<AppRole, Permission[]> = {
  // SOC analyst — full operational control
  analyst: [
    "incidents.view",
    "incidents.create",
    "incidents.status",
    "incidents.assign",
    "incidents.delete",
    "incidents.verify",
    "correlation.view",
    "notifications.view",
    "reports.view",
    "settings.edit",
    "users.manage",
  ],
  // Standard user — may only browse and report incidents
  user: ["incidents.view", "incidents.create"],
};

export function normalizeRole(role?: string | null): AppRole {
  const value = (role ?? "").toLowerCase();
  if (value === "analyst" || value === "admin" || value === "soc analyst" || value === "soc lead") {
    return "analyst";
  }
  return "user";
}

export function can(role: AppRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function roleLabel(role: AppRole): string {
  return role === "analyst" ? "SOC Analyst" : "Standard User";
}
