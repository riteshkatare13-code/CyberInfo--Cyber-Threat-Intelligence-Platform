import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { toast } from "sonner";
import { syncExternalFeedsFn, getFeedSyncStatusFn } from "@/lib/feed-sync-functions";
import { cn } from "@/lib/utils";

interface SyncFeedsButtonProps {
  className?: string;
  /** Compact icon-only variant for tight header spaces */
  compact?: boolean;
  /** Show "Last synced Xm ago" text sourced from feed_sync_status */
  showLastSynced?: boolean;
}

/**
 * Pulls fresh CVE Records from CVE.org (via the NVD API) and new posts from
 * the Rapid7 blog RSS feed, upserts them, and auto-opens incidents for
 * anything Critical/High. Invalidates every query that surfaces this data so
 * the UI updates immediately.
 */
export function SyncFeedsButton({ className, compact = false, showLastSynced = false }: SyncFeedsButtonProps) {
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: ["feed-sync-status"],
    queryFn: () => getFeedSyncStatusFn(),
    enabled: showLastSynced,
    refetchInterval: showLastSynced ? 60_000 : false,
  });

  const mutation = useMutation({
    mutationFn: () => syncExternalFeedsFn(),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["cves"] });
      queryClient.invalidateQueries({ queryKey: ["cve-stats"] });
      queryClient.invalidateQueries({ queryKey: ["rapid7"] });
      queryClient.invalidateQueries({ queryKey: ["incidents"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["feeds"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["feed-sync-status"] });

      const parts = [
        `${result.cve.inserted} new CVE${result.cve.inserted === 1 ? "" : "s"} from CVE.org`,
        `${result.rapid7.inserted} new Rapid7 post${result.rapid7.inserted === 1 ? "" : "s"}`,
      ];
      if (result.incidentsCreated > 0) {
        parts.push(`${result.incidentsCreated} incident${result.incidentsCreated === 1 ? "" : "s"} auto-opened`);
      }
      toast.success("Live feeds synced", { description: parts.join(" · ") });
    },
    onError: (error: unknown) => {
      toast.error("Feed sync failed", {
        description: error instanceof Error ? error.message : "Please try again shortly.",
      });
    },
  });

  const lastSynced = statusQuery.data
    ?.map((s) => s.last_synced_at)
    .filter((v): v is string => Boolean(v))
    .sort()
    .at(-1);

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => mutation.mutate()}
        disabled={mutation.isPending}
        className={cn(
          "inline-flex items-center gap-2 rounded-lg border border-cyan/30 bg-cyan/10 px-3 py-2 text-sm font-medium text-cyan transition-all hover:bg-cyan/15 hover:shadow-[0_0_16px_-4px] hover:shadow-cyan/40 disabled:opacity-60",
          compact && "px-2 py-2",
          className,
        )}
        title="Sync live CVE.org and Rapid7 blog feeds"
      >
        <RefreshCw className={cn("h-4 w-4", mutation.isPending && "animate-spin")} />
        {!compact && (mutation.isPending ? "Syncing…" : "Sync Live Feeds")}
      </button>
      {showLastSynced && lastSynced && (
        <span className="text-xs text-muted-foreground">
          Last synced {formatDistanceToNow(new Date(lastSynced), { addSuffix: true })}
        </span>
      )}
      {showLastSynced && !lastSynced && !statusQuery.isLoading && (
        <span className="text-xs text-muted-foreground">Not synced yet</span>
      )}
    </div>
  );
}
