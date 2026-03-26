// Shared KPI metric card — muted by default, accent only for alert states

import { ReactNode } from "react";

type Accent = "default" | "success" | "warning" | "danger";

interface KpiCardProps {
  label: string;
  value: ReactNode;
  subtitle?: string;
  accent?: Accent;
  href?: string;
}

const accentStyles: Record<Accent, string> = {
  default: "text-gray-900",
  success: "text-green-600",
  warning: "text-amber-600",
  danger: "text-red-600",
};

export function KpiCard({ label, value, subtitle, accent = "default", href }: KpiCardProps) {
  const content = (
    <>
      <p className="text-xs text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${accentStyles[accent]}`}>{value}</p>
      {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
    </>
  );

  const base = "bg-white border border-gray-200 rounded-lg p-4";

  if (href) {
    return (
      <a href={href} className={`${base} block hover:border-gray-300 transition-colors`}>
        {content}
      </a>
    );
  }

  return <div className={base}>{content}</div>;
}
