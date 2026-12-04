import { createFileRoute } from "@tanstack/react-router";
import { Shield, Bell, Eye, Lock, Database, Globe, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { RequirePermission } from "@/components/require-permission";
import { useAuth } from "@/lib/session";
import { useTheme } from "@/lib/theme";
import { roleLabel } from "@/lib/roles";

export const Route = createFileRoute("/_app/settings")({
  component: () => (
    <RequirePermission permission="settings.edit">
      <SettingsPage />
    </RequirePermission>
  ),
  head: () => ({
    meta: [
      { title: "Settings — CyberInfo" },
      { name: "description", content: "Configure CyberInfo platform settings and integrations." },
    ],
  }),
});

const tabs = [
  { id: "profile", label: "Profile", icon: Shield },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "security", label: "Security", icon: Lock },
  { id: "integrations", label: "Integrations", icon: Database },
  { id: "appearance", label: "Appearance", icon: Eye },
];

function SettingsPage() {
  const auth = useAuth();
  const { theme, setTheme } = useTheme();
  const [activeTab, setActiveTab] = useState("profile");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [slackAlerts, setSlackAlerts] = useState(false);

  if (!auth.user) return null;
  const user = auth.user;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your account, security, and integrations.</p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="w-full shrink-0 lg:w-64">
          <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  activeTab === tab.id
                    ? "bg-cyan/10 text-cyan"
                    : "text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                )}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-6">
          {activeTab === "profile" && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Profile Information</h2>
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-cyan/10 text-xl font-semibold text-cyan">
                  {user.initials}
                </div>
                <div>
                  <p className="text-base font-medium text-foreground">{user.name}</p>
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                  <p className="text-xs text-cyan">{roleLabel(user.role)}</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name" value={user.name} />
                <Field label="Email" value={user.email} />
                <Field label="Role" value={roleLabel(user.role)} />
                <Field label="Department" value="Security Operations" />
              </div>
              <button className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                Save changes
              </button>
            </div>
          )}

          {activeTab === "notifications" && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Notification Preferences</h2>
              <ToggleRow
                label="Email alerts"
                description="Receive incident and feed alerts via email."
                checked={emailAlerts}
                onChange={setEmailAlerts}
              />
              <ToggleRow
                label="Slack alerts"
                description="Post critical alerts to the configured Slack channel."
                checked={slackAlerts}
                onChange={setSlackAlerts}
              />
              <ToggleRow
                label="Browser push notifications"
                description="Show native notifications when new incidents arrive."
                checked={true}
                onChange={() => {}}
              />
            </div>
          )}

          {activeTab === "security" && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Security</h2>
              <div className="grid gap-4">
                <Field label="Current password" value="••••••••" type="password" />
                <Field label="New password" value="" placeholder="Enter new password" type="password" />
                <Field label="Confirm password" value="" placeholder="Confirm new password" type="password" />
              </div>
              <button className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                Update password
              </button>
            </div>
          )}

          {activeTab === "integrations" && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Threat Intelligence Integrations</h2>
              <div className="space-y-3">
                <IntegrationRow name="VirusTotal" status="Connected" lastSync="2 minutes ago" />
                <IntegrationRow name="Abuse.ch URLhaus" status="Connected" lastSync="5 minutes ago" />
                <IntegrationRow name="MISP Community" status="Connected" lastSync="12 minutes ago" />
                <IntegrationRow name="Shodan Monitor" status="Error" lastSync="4 hours ago" />
                <IntegrationRow name="AlienVault OTX" status="Connected" lastSync="1 hour ago" />
              </div>
            </div>
          )}

          {activeTab === "appearance" && (
            <div className="space-y-5">
              <h2 className="text-lg font-semibold text-foreground">Appearance</h2>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setTheme("dark")}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-3",
                    theme === "dark" ? "border-cyan bg-cyan/10 text-cyan" : "border-border bg-card text-foreground"
                  )}
                >
                  <Moon className="h-4 w-4" />
                  Dark
                </button>
                <button
                  onClick={() => setTheme("light")}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-3",
                    theme === "light" ? "border-cyan bg-cyan/10 text-cyan" : "border-border bg-card text-foreground"
                  )}
                >
                  <Sun className="h-4 w-4" />
                  Light
                </button>
              </div>
              <p className="text-sm text-muted-foreground">
                Applies immediately and is remembered on this device. You can also toggle it from the sun/moon icon in the header.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, placeholder, type = "text" }: { label: string; value?: string; placeholder?: string; type?: string }) {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type}
        defaultValue={value}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-lg border border-input bg-secondary px-3 py-2 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
      />
    </div>
  );
}

function ToggleRow({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        className={cn(
          "relative h-6 w-11 rounded-full transition-colors",
          checked ? "bg-cyan" : "bg-secondary"
        )}
      >
        <span
          className={cn(
            "absolute top-1 h-4 w-4 rounded-full bg-white transition-transform",
            checked ? "left-6" : "left-1"
          )}
        />
      </button>
    </div>
  );
}

function IntegrationRow({ name, status, lastSync }: { name: string; status: string; lastSync: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border/40 bg-secondary/30 px-4 py-3">
      <div className="flex items-center gap-3">
        <Database className="h-4 w-4 text-cyan" />
        <div>
          <p className="text-sm font-medium text-foreground">{name}</p>
          <p className="text-xs text-muted-foreground">Last sync {lastSync}</p>
        </div>
      </div>
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-xs font-medium",
          status === "Connected" ? "bg-emerald-500/10 text-emerald-500" : "bg-critical/10 text-critical"
        )}
      >
        {status}
      </span>
    </div>
  );
}
