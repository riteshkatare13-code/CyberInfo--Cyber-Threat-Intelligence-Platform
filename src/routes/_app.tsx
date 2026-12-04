import { createFileRoute, Link, useRouter, Outlet, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Shield,
  BarChart3,
  FileText,
  LayoutDashboard,
  Bell,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Sun,
  Moon,
  Activity,
  Search,
  Users,
  Database,
  Newspaper,
  Radar,
  Gauge,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { getSessionFn } from "@/lib/auth";
import { getUnreadCountFn } from "@/lib/incident-functions";
import { useQuery } from "@tanstack/react-query";
import { roleLabel, type Permission } from "@/lib/roles";

export const Route = createFileRoute("/_app")({
  // Server-verified session gate: the encrypted session cookie is checked before
  // any protected page renders, so URLs cannot be visited without signing in.
  beforeLoad: async () => {
    const { user } = await getSessionFn();
    if (!user) throw redirect({ to: "/login", replace: true });
    return { sessionUser: user };
  },
  component: AppLayout,
});


interface NavItem {
  label: string;
  to: string;
  icon: React.ElementType;
  section?: "operations" | "intelligence" | "system";
  permission: Permission;
}

const navItems: NavItem[] = [
  {
    label: "Dashboard",
    to: "/dashboard",
    icon: Gauge,
    section: "operations",
    permission: "correlation.view",
  },
  {
    label: "Threat Correlation",
    to: "/threat-correlation",
    icon: BarChart3,
    section: "operations",
    permission: "correlation.view",
  },
  {
    label: "My Incidents",
    to: "/my-incidents",
    icon: Radar,
    section: "operations",
    permission: "correlation.view",
  },
  {
    label: "Incident Management",
    to: "/incidents",
    icon: LayoutDashboard,
    section: "operations",
    permission: "incidents.view",
  },
  {
    label: "Threat Feeds",
    to: "/threat-correlation",
    icon: Activity,
    section: "intelligence",
    permission: "correlation.view",
  },
  {
    label: "CVE Database",
    to: "/cve-database",
    icon: Database,
    section: "intelligence",
    permission: "incidents.view",
  },
  {
    label: "Rapid7 Blogs",
    to: "/rapid7-blogs",
    icon: Newspaper,
    section: "intelligence",
    permission: "incidents.view",
  },
  {
    label: "Reports",
    to: "/reports",
    icon: FileText,
    section: "intelligence",
    permission: "reports.view",
  },
  {
    label: "Notifications",
    to: "/notifications",
    icon: Bell,
    section: "system",
    permission: "notifications.view",
  },
  {
    label: "User Management",
    to: "/users",
    icon: Users,
    section: "system",
    permission: "users.manage",
  },
  {
    label: "Settings",
    to: "/settings",
    icon: Settings,
    section: "system",
    permission: "settings.edit",
  },
];

function AppLayout() {
  const router = useRouter();
  const auth = useAuth();
  const { theme, toggleTheme } = useTheme();
  const unreadQuery = useQuery({
    queryKey: ["notifications-unread-count"],
    queryFn: () => getUnreadCountFn(),
    enabled: auth.can("notifications.view"),
    refetchInterval: 60_000,
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("cyberinfo:sidebar-collapsed") === "1";
  });
  const pathname = router.state.location.pathname;

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem("cyberinfo:sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  };

  useEffect(() => {
    if (auth.ready && !auth.user) {
      router.navigate({ to: "/login", replace: true });
    }
  }, [auth.ready, auth.user, router]);

  const logout = async () => {
    await auth.signOut();
    await router.invalidate();
    router.navigate({ to: "/login", replace: true });
  };


  const visible = navItems.filter((n) => auth.can(n.permission));
  const operations = visible.filter((n) => n.section === "operations");
  const intelligence = visible.filter((n) => n.section === "intelligence");
  const system = visible.filter((n) => n.section === "system");

  if (!auth.ready || !auth.user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Checking your session...
      </div>
    );
  }


  return (
    <div className="relative flex min-h-screen bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 transform border-r border-sidebar-border bg-sidebar transition-all duration-300 ease-in-out lg:translate-x-0 lg:static",
          collapsed ? "w-[76px]" : "w-64",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex h-full flex-col">
          <div className={cn("flex h-16 items-center gap-3 border-b border-sidebar-border px-5", collapsed && "justify-center px-0")}>
            <div className="gradient-cyan flex h-9 w-9 shrink-0 items-center justify-center rounded-lg shadow-sm shadow-primary/20">
              <Shield className="h-5 w-5 text-primary-foreground" />
            </div>
            {!collapsed && (
              <>
                <span className="text-lg font-semibold tracking-tight text-sidebar-foreground">
                  CyberInfo
                </span>
                <span className="ml-auto hidden h-2 w-2 rounded-full bg-low glow-pulse lg:block" title="Systems nominal" />
              </>
            )}
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden text-sidebar-foreground/60 hover:text-sidebar-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="cyber-scrollbar flex-1 space-y-6 overflow-y-auto px-3 py-5">
            <NavGroup title="Operations" items={operations} pathname={pathname} collapsed={collapsed} />
            <NavGroup title="Intelligence" items={intelligence} pathname={pathname} collapsed={collapsed} />
            <NavGroup title="System" items={system} pathname={pathname} collapsed={collapsed} />
          </nav>

          <div className="border-t border-sidebar-border p-3">
            <button
              onClick={toggleCollapsed}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className={cn(
                "hidden w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground lg:flex",
                collapsed && "justify-center px-0",
              )}
            >
              {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
              {!collapsed && "Collapse"}
            </button>
            <button
              onClick={logout}
              title="Sign out"
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground",
                collapsed && "justify-center px-0",
              )}
            >
              <LogOut className="h-4 w-4" />
              {!collapsed && "Sign out"}
            </button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="relative z-10 flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-muted-foreground hover:bg-secondary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              onClick={toggleCollapsed}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden rounded-lg p-2 text-muted-foreground hover:bg-secondary lg:block"
            >
              {collapsed ? <ChevronsRight className="h-5 w-5" /> : <ChevronsLeft className="h-5 w-5" />}
            </button>
            <div className="hidden items-center gap-2 text-sm text-muted-foreground md:flex">
              <span>Platform</span>
              <ChevronRight className="h-4 w-4" />
              <span className="text-foreground">Operations</span>
            </div>
          </div>

          <div className="flex items-center gap-3 md:gap-5">
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search incidents, IOCs..."
                className="h-9 w-64 rounded-lg border border-input bg-secondary/70 px-9 text-sm text-foreground placeholder:text-muted-foreground transition-shadow focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/30 focus:bg-card"
              />
            </div>
            <button
              onClick={toggleTheme}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            {auth.can("notifications.view") && (
              <Link
                to="/notifications"
                className="relative rounded-lg p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <Bell className="h-5 w-5" />
                {(unreadQuery.data ?? 0) > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-critical px-1 text-[10px] font-semibold leading-none text-white glow-pulse">
                    {(unreadQuery.data ?? 0) > 9 ? "9+" : unreadQuery.data}
                  </span>
                )}
              </Link>
            )}
            <div className="flex items-center gap-3 border-l border-border pl-3">
              <div className="hidden text-right lg:block">
                <p className="text-sm font-medium text-foreground">{auth.user.name}</p>
                <p className="text-xs text-muted-foreground">{roleLabel(auth.user.role)}</p>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary ring-2 ring-primary/15 ring-offset-2 ring-offset-background">
                {auth.user.initials}
              </div>
            </div>

          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function NavGroup({
  title,
  items,
  pathname,
  collapsed,
}: {
  title: string;
  items: NavItem[];
  pathname: string;
  collapsed: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      {!collapsed && (
        <h3 className="px-3 text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/40">
          {title}
        </h3>
      )}
      <ul className={cn("space-y-1", !collapsed && "mt-2")}>
        {items.map((item) => {
          const isActive = pathname === item.to || pathname.startsWith(`${item.to}/`);
          return (
            <li key={item.to}>
              <Link
                to={item.to}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  collapsed && "justify-center px-0",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                <item.icon
                  className={cn(
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive ? "text-primary" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground"
                  )}
                />
                {!collapsed && item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
