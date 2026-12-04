import { Link } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/session";
import type { Permission } from "@/lib/roles";

/** Renders children only when the signed-in user holds the permission. */
export function RequirePermission({
  permission,
  children,
}: {
  permission: Permission;
  children: ReactNode;
}) {
  const auth = useAuth();

  if (!auth.ready) {
    return <div className="p-6 text-sm text-muted-foreground">Loading...</div>;
  }

  if (!auth.can(permission)) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-critical/10">
          <ShieldAlert className="h-6 w-6 text-critical" />
        </div>
        <h1 className="mt-4 text-lg font-semibold text-foreground">Restricted area</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This section is available to SOC analysts only. Your account can view and report incidents.
        </p>
        <Link
          to="/incidents"
          className="mt-5 inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Go to incidents
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
