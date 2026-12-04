import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status: string;
  className?: string;
}

const statusConfig: Record<string, { bg: string; text: string; label: string; dot: string }> = {
  New: { bg: "bg-cyan/10", text: "text-cyan", label: "New", dot: "bg-cyan" },
  Triaging: { bg: "bg-info/10", text: "text-info", label: "Triaging", dot: "bg-info" },
  "In Progress": { bg: "bg-high/10", text: "text-high", label: "In Progress", dot: "bg-high" },
  Contained: { bg: "bg-low/10", text: "text-low", label: "Contained", dot: "bg-low" },
  Resolved: { bg: "bg-emerald-500/10", text: "text-emerald-500", label: "Resolved", dot: "bg-emerald-500" },
  Closed: { bg: "bg-muted/50", text: "text-muted-foreground", label: "Closed", dot: "bg-muted-foreground" },
  Open: { bg: "bg-cyan/10", text: "text-cyan", label: "Open", dot: "bg-cyan" },
  "Pending Verification": {
    bg: "bg-amber-500/10",
    text: "text-amber-500",
    label: "Pending Verification",
    dot: "bg-amber-500",
  },
  Rejected: { bg: "bg-critical/10", text: "text-critical", label: "Rejected", dot: "bg-critical" },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig["New"];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        config.bg,
        config.text,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dot)} />
      {config.label}
    </span>
  );
}
