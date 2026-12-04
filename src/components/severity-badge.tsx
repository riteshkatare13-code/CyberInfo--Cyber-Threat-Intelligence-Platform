import { cn } from "@/lib/utils";

interface SeverityBadgeProps {
  severity: string;
  className?: string;
}

const severityConfig: Record<string, { bg: string; text: string; label: string }> = {
  Critical: { bg: "bg-critical/15", text: "text-critical", label: "Critical" },
  High: { bg: "bg-high/15", text: "text-high", label: "High" },
  Medium: { bg: "bg-medium/15", text: "text-medium", label: "Medium" },
  Low: { bg: "bg-low/15", text: "text-low", label: "Low" },
  Info: { bg: "bg-info/15", text: "text-info", label: "Info" },
};

export function SeverityBadge({ severity, className }: SeverityBadgeProps) {
  const config = severityConfig[severity] || severityConfig["Info"];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        config.bg,
        config.text,
        className
      )}
    >
      {config.label}
    </span>
  );
}
