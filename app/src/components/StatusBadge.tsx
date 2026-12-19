export function StatusBadge({
  status,
  approvalStatus,
}: {
  status: string;
  approvalStatus?: string;
}) {
  if (approvalStatus === "draft") {
    return (
      <span className="inline-flex items-center rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 ring-1 ring-inset ring-purple-200">
        Draft
      </span>
    );
  }
  const styles: Record<string, string> = {
    fresh: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    stale: "bg-amber-50 text-amber-800 ring-amber-200",
    expired: "bg-red-50 text-red-700 ring-red-200",
    retired: "bg-slate-100 text-slate-600 ring-slate-200",
  };
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        styles[status] || styles.fresh
      }`}
    >
      {label}
    </span>
  );
}
