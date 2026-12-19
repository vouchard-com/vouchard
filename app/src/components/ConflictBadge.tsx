import { ConflictDTO } from "@/types";

export function ConflictBadge({ conflicts }: { conflicts?: ConflictDTO[] }) {
  if (!conflicts || conflicts.length === 0) return null;
  return (
    <span className="inline-flex items-center rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
      Conflict ({conflicts.length})
    </span>
  );
}
