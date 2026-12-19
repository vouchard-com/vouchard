export function daysSince(dateStr?: string | Date | null): number {
  if (!dateStr) return 0;
  const d = typeof dateStr === "string" ? new Date(dateStr) : dateStr;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}

export function formatDriftReason(reason?: string | null, detail?: Record<string, unknown> | null): string {
  if (!reason) return "";
  switch (reason) {
    case "numeric_changed":
      return `${detail?.column || "threshold"}: ${detail?.oldValue ?? "?"} → ${detail?.newValue ?? "?"}`;
    case "definition_changed":
      return `definition changed: "${String(detail?.oldDescription || "").slice(0, 24)}" → "${String(detail?.newDescription || "").slice(0, 24)}"`;
    case "logic_changed":
      return "SQL logic changed";
    case "schema_changed":
      return "columns changed";
    case "dependency_changed":
      return "upstream ref() changed";
    case "slo_expired":
      return "SLO expired";
    case "demo_drift":
      return "Simulated change (demo)";
    default:
      return reason.replace(/_/g, " ");
  }
}
