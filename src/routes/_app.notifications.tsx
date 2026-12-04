import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { queryOptions } from "@tanstack/react-query";
import { Bell, AlertTriangle, Info, CheckCircle2, AlertCircle, Trash2, Check } from "lucide-react";
import { getNotificationsFn, markAllNotificationsReadFn, markNotificationReadFn } from "@/lib/incident-functions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { RequirePermission } from "@/components/require-permission";

const notificationsQuery = queryOptions({
  queryKey: ["notifications"],
  queryFn: () => getNotificationsFn(),
});

export const Route = createFileRoute("/_app/notifications")({
  component: () => (
    <RequirePermission permission="notifications.view">
      <NotificationsPage />
    </RequirePermission>
  ),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(notificationsQuery);
  },
  head: () => ({
    meta: [
      { title: "Notifications — CyberInfo" },
      { name: "description", content: "System notifications and alerts for the SOC team." },
    ],
  }),
});

const typeIcons = {
  alert: AlertTriangle,
  warning: AlertCircle,
  info: Info,
  success: CheckCircle2,
};

const typeStyles = {
  alert: "bg-critical/10 text-critical",
  warning: "bg-high/10 text-high",
  info: "bg-cyan/10 text-cyan",
  success: "bg-emerald-500/10 text-emerald-500",
};

function NotificationsPage() {
  const queryClient = useQueryClient();
  const notifications = useSuspenseQuery(notificationsQuery);

  const markRead = useMutation({
    mutationFn: (vars: { id: string }) => markNotificationReadFn({ data: vars }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAll = useMutation({
    mutationFn: () => markAllNotificationsReadFn(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Notifications</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {notifications.data.filter((n) => !n.read).length} unread notifications
          </p>
        </div>
        <button
          onClick={() => markAll.mutate()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <Check className="h-4 w-4" />
          Mark all read
        </button>
      </div>

      <div className="rounded-xl border border-border/60 bg-card/90 backdrop-blur-sm transition-colors duration-200 hover:border-cyan/25 overflow-hidden">
        <div className="divide-y divide-border/40">
          {notifications.data.map((notification) => {
            const Icon = typeIcons[notification.type];
            return (
              <div
                key={notification.id}
                className={cn(
                  "flex items-start gap-4 p-4 transition-colors",
                  !notification.read ? "bg-cyan/5" : "hover:bg-secondary/30"
                )}
              >
                <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", typeStyles[notification.type])}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-foreground">{notification.title}</p>
                    <span className="text-xs text-muted-foreground">
                      {new Date(notification.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{notification.message}</p>
                </div>
                <button
                  onClick={() => markRead.mutate({ id: notification.id })}
                  disabled={notification.read}
                  className={cn(
                    "rounded-lg p-2 transition-colors",
                    notification.read
                      ? "text-muted-foreground"
                      : "text-cyan hover:bg-cyan/10"
                  )}
                  title={notification.read ? "Already read" : "Mark as read"}
                >
                  {notification.read ? <Check className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
