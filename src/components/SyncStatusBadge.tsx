import type { SyncStatus } from "../types";

interface SyncStatusBadgeProps {
  status: SyncStatus | "new" | undefined;
  size?: "sm" | "md";
}

export function SyncStatusBadge({ status, size = "sm" }: SyncStatusBadgeProps) {
  if (!status) return null;

  const sizeClasses = size === "sm" ? "w-2 h-2" : "w-3 h-3";

  const statusConfig: Record<string, { color: string; title: string }> = {
    new: {
      color: "bg-blue-500",
      title: "New - not yet published",
    },
    synced: {
      color: "bg-green-500",
      title: "Synced with 3thousand.org",
    },
    modified: {
      color: "bg-orange-500",
      title: "Modified locally - needs sync",
    },
    conflict: {
      color: "bg-red-500",
      title: "Conflict - remote and local changes",
    },
  };

  const config = statusConfig[status];
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!config) return null;

  return (
    <span
      className={`inline-block rounded-full ${sizeClasses} ${config.color}`}
      title={config.title}
    />
  );
}

interface SyncStatusLabelProps {
  status: SyncStatus | "new" | undefined;
}

export function SyncStatusLabel({ status }: SyncStatusLabelProps) {
  if (!status) return null;

  const statusConfig: Record<
    string,
    { color: string; label: string; bgColor: string }
  > = {
    new: {
      color: "text-blue-400",
      bgColor: "bg-blue-500/10",
      label: "New",
    },
    synced: {
      color: "text-green-400",
      bgColor: "bg-green-500/10",
      label: "Synced",
    },
    modified: {
      color: "text-orange-400",
      bgColor: "bg-orange-500/10",
      label: "Modified",
    },
    conflict: {
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Conflict",
    },
  };

  const config = statusConfig[status];
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  if (!config) return null;

  return (
    <span
      className={`text-xs px-1.5 py-0.5 rounded ${config.color} ${config.bgColor}`}
    >
      {config.label}
    </span>
  );
}
