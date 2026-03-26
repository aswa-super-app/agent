// Centralized status badge with consistent color mapping across all domains

interface StatusBadgeProps {
  status: string;
  variant?: "dot" | "pill";
}

// PascalCase enum → human-readable display text
const LABEL_MAP: Record<string, string> = {
  PendingApproval: "Pending Approval",
  BankTransfer: "Bank Transfer",
  OneTime: "One Time",
  HalfYearly: "Half Yearly",
  CorporateOrganization: "Corporate Organization",
  RetailOrganization: "Retail Organization",
  PendingRemit: "Pending",
  PartialRemit: "Partial",
};

const COLOR_MAP: Record<string, string> = {
  // Green — success/completed
  Active: "bg-green-50 text-green-700",
  Paid: "bg-green-50 text-green-700",
  Completed: "bg-green-50 text-green-700",
  Released: "bg-green-50 text-green-700",
  Posted: "bg-green-50 text-green-700",
  Remitted: "bg-green-50 text-green-700",
  Acknowledged: "bg-green-50 text-green-700",
  // Amber — pending/in-progress
  Held: "bg-amber-50 text-amber-700",
  Pending: "bg-amber-50 text-amber-700",
  PendingApproval: "bg-amber-50 text-amber-700",
  PendingRemit: "bg-amber-50 text-amber-700",
  Partial: "bg-amber-50 text-amber-700",
  PartialRemit: "bg-amber-50 text-amber-700",
  Outstanding: "bg-amber-50 text-amber-700",
  Draft: "bg-amber-50 text-amber-700",
  Prepared: "bg-amber-50 text-amber-700",
  Sent: "bg-amber-50 text-amber-700",
  Accrued: "bg-amber-50 text-amber-700",
  // Red — alert/overdue
  Overdue: "bg-red-50 text-red-700",
  Forfeited: "bg-red-50 text-red-700",
  Failed: "bg-red-50 text-red-700",
  Cancelled: "bg-red-50 text-red-700",
  // Gray — inactive/reversed
  Inactive: "bg-gray-100 text-gray-500",
  Reversed: "bg-gray-100 text-gray-500",
  // Domain-specific — ranks and categories
  FAR: "bg-indigo-50 text-indigo-700",
  AA: "bg-teal-50 text-teal-700",
  CorporateOrganization: "bg-blue-50 text-blue-700",
  RetailOrganization: "bg-purple-50 text-purple-700",
  Individual: "bg-gray-50 text-gray-700",
};

const DOT_COLOR_MAP: Record<string, string> = {
  Active: "bg-green-500",
  Paid: "bg-green-500",
  Completed: "bg-green-500",
  Released: "bg-green-500",
  Posted: "bg-green-500",
  Remitted: "bg-green-500",
  Acknowledged: "bg-green-500",
  Held: "bg-amber-500",
  Pending: "bg-amber-500",
  PendingApproval: "bg-amber-500",
  PendingRemit: "bg-amber-500",
  Partial: "bg-amber-500",
  PartialRemit: "bg-amber-500",
  Outstanding: "bg-amber-500",
  Draft: "bg-amber-500",
  Prepared: "bg-amber-500",
  Sent: "bg-amber-500",
  Accrued: "bg-amber-500",
  Overdue: "bg-red-500",
  Forfeited: "bg-red-500",
  Failed: "bg-red-500",
  Cancelled: "bg-red-500",
  Inactive: "bg-gray-400",
  Reversed: "bg-gray-400",
  FAR: "bg-indigo-500",
  AA: "bg-teal-500",
};

export function StatusBadge({ status, variant = "pill" }: StatusBadgeProps) {
  const label = LABEL_MAP[status] || status;

  if (variant === "dot") {
    const dotColor = DOT_COLOR_MAP[status] || "bg-gray-400";
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-gray-700">
        <span className={`inline-block w-2 h-2 rounded-full ${dotColor}`} />
        {label}
      </span>
    );
  }

  const colors = COLOR_MAP[status] || "bg-gray-100 text-gray-600";
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${colors}`}>
      {label}
    </span>
  );
}
