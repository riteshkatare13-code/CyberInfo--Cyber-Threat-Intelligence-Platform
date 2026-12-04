import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Plus,
  Trash2,
  Pencil,
  Users as UsersIcon,
  ShieldCheck,
  Eye,
  X,
  ArrowUpCircle,
  ArrowDownCircle,
  Ban,
  RotateCcw,
  MailWarning,
} from "lucide-react";
import { createUserFn, deleteUserFn, listUsersFn, setUserBannedFn, setUserRoleFn, updateUserFn } from "@/lib/user-functions";
import { RequirePermission } from "@/components/require-permission";
import { useAuth } from "@/lib/session";
import type { AppRole } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { TiltCard } from "@/components/effects/tilt-card";

export const Route = createFileRoute("/_app/users")({
  component: UsersRoute,
  head: () => ({
    meta: [
      { title: "User Management — CyberInfo" },
      { name: "description", content: "Create, edit, and assign roles to CyberInfo SOC platform users." },
      { property: "og:title", content: "User Management — CyberInfo" },
      { property: "og:description", content: "Create, edit, and assign roles to CyberInfo SOC platform users." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function UsersRoute() {
  return (
    <RequirePermission permission="users.manage">
      <UsersPage />
    </RequirePermission>
  );
}

interface FormState {
  id?: string;
  name: string;
  email: string;
  password: string;
  role: AppRole;
}

const emptyForm: FormState = { name: "", email: "", password: "", role: "user" };

function UsersPage() {
  const auth = useAuth();
  const actorId = auth.user!.id;
  const queryClient = useQueryClient();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const users = useQuery({
    queryKey: ["users"],
    queryFn: () => listUsersFn(),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["users"] });
    setForm(null);
    setError(null);
  };
  const onError = (e: Error) => setError(e.message);

  const create = useMutation({
    mutationFn: (vars: FormState) =>
      createUserFn({
        data: { name: vars.name, email: vars.email, password: vars.password, role: vars.role },
      }),
    onSuccess: invalidate,
    onError,
  });

  const update = useMutation({
    mutationFn: (vars: FormState) =>
      updateUserFn({
        data: {
          id: vars.id!,
          name: vars.name,
          email: vars.email,
          role: vars.role,
          ...(vars.password ? { password: vars.password } : {}),
        },
      }),
    onSuccess: invalidate,
    onError,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteUserFn({ data: { id } }),

    onSuccess: invalidate,
    onError,
  });

  const setRole = useMutation({
    mutationFn: (vars: { id: string; role: AppRole }) => setUserRoleFn({ data: vars }),
    onSuccess: invalidate,
    onError,
  });

  const setBanned = useMutation({
    mutationFn: (vars: { id: string; banned: boolean }) => setUserBannedFn({ data: vars }),
    onSuccess: invalidate,
    onError,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError(null);
    if (form.id) update.mutate(form);
    else create.mutate(form);
  };

  const list = users.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">User Management</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add analysts and standard users, and control what each role can do.
          </p>
        </div>
        <button
          onClick={() => {
            setForm({ ...emptyForm });
            setError(null);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-all hover:bg-primary/90 hover:shadow-lg hover:shadow-cyan/20"
        >
          <Plus className="h-4 w-4" />
          Add user
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total users" value={list.length} icon={UsersIcon} />
        <StatCard label="SOC analysts" value={list.filter((u) => u.role === "analyst").length} icon={ShieldCheck} />
        <StatCard label="Standard users" value={list.filter((u) => u.role === "user").length} icon={Eye} />
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border/60 bg-secondary/40 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  Loading users...
                </td>
              </tr>
            )}
            {!users.isLoading && list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                  No users yet — accounts appear here as soon as someone registers.
                </td>
              </tr>
            )}
            {list.map((u) => {
              const isSelf = u.id === actorId;
              return (
                <tr key={u.id} className={cn("border-b border-border/40 last:border-0 hover:bg-secondary/30", u.banned && "opacity-60")}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan/10 text-xs font-semibold text-cyan">
                        {u.initials}
                      </div>
                      <span className="font-medium text-foreground">
                        {u.name}
                        {isSelf && <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex rounded-md px-2 py-1 text-xs font-medium",
                        u.role === "analyst" ? "bg-cyan/10 text-cyan" : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {u.role === "analyst" ? "SOC Analyst" : "Standard User"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      {u.banned ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-critical/10 px-2 py-1 text-xs font-medium text-critical">
                          <Ban className="h-3 w-3" />
                          Banned
                        </span>
                      ) : !u.emailConfirmed ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-medium/10 px-2 py-1 text-xs font-medium text-medium" title="Hasn't clicked their confirmation email yet">
                          <MailWarning className="h-3 w-3" />
                          Unverified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-low/10 px-2 py-1 text-xs font-medium text-low">
                          Active
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setRole.mutate({ id: u.id, role: u.role === "analyst" ? "user" : "analyst" })}
                        disabled={isSelf || setRole.isPending}
                        title={u.role === "analyst" ? "Demote to Standard User" : "Promote to SOC Analyst"}
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:text-cyan disabled:opacity-40"
                        aria-label={u.role === "analyst" ? `Demote ${u.name}` : `Promote ${u.name}`}
                      >
                        {u.role === "analyst" ? <ArrowDownCircle className="h-4 w-4" /> : <ArrowUpCircle className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => setBanned.mutate({ id: u.id, banned: !u.banned })}
                        disabled={isSelf || setBanned.isPending}
                        title={u.banned ? "Unban account" : "Ban account"}
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:text-medium disabled:opacity-40"
                        aria-label={u.banned ? `Unban ${u.name}` : `Ban ${u.name}`}
                      >
                        {u.banned ? <RotateCcw className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                      </button>
                      <button
                        onClick={() => {
                          setForm({ id: u.id, name: u.name, email: u.email, password: "", role: u.role });
                          setError(null);
                        }}
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:text-foreground"
                        aria-label={`Edit ${u.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`Permanently delete ${u.name}'s account? This cannot be undone.`)) {
                            remove.mutate(u.id);
                          }
                        }}
                        disabled={isSelf || remove.isPending}
                        className="rounded-lg border border-border p-2 text-muted-foreground hover:text-critical disabled:opacity-40"
                        aria-label={`Delete ${u.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={submit}
            className="w-full max-w-md rounded-2xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">{form.id ? "Edit user" : "Add user"}</h2>
              <button type="button" onClick={() => setForm(null)} className="text-muted-foreground hover:text-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <Input
                label="Full name"
                value={form.name}
                onChange={(v) => setForm({ ...form, name: v })}
                required
              />
              <Input
                label="Email"
                type="email"
                value={form.email}
                onChange={(v) => setForm({ ...form, email: v })}
                required
              />
              <Input
                label={form.id ? "New password (optional)" : "Password"}
                type="password"
                value={form.password}
                onChange={(v) => setForm({ ...form, password: v })}
                required={!form.id}
              />
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Role</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as AppRole })}
                  className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm text-foreground focus:border-ring focus:outline-none"
                >
                  <option value="user">Standard User — view &amp; report incidents</option>
                  <option value="analyst">SOC Analyst — full operations access</option>
                </select>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="rounded-lg border border-border px-4 py-2 text-sm text-foreground hover:bg-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={create.isPending || update.isPending}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
              >
                {form.id ? "Save changes" : "Create user"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon }: { label: string; value: number; icon: React.ElementType }) {
  return (
    <TiltCard maxTilt={5}>
      <div className="p-4">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <Icon className="h-4 w-4 text-cyan" />
        </div>
        <p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
      </div>
    </TiltCard>
  );
}

function Input({
  label,
  value,
  onChange,
  type = "text",
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <input
        type={type}
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-input bg-secondary px-3 py-2.5 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/20"
      />
    </div>
  );
}
