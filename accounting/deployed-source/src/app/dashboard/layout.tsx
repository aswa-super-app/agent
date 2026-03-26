"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import ChatBubble from "@/components/chat/chat-bubble";
import { OfflineProvider } from "@/components/offline/offline-provider";
import { OfflineBanner } from "@/components/offline/offline-banner";

const sections = [
  {
    items: [
      { href: "/dashboard", label: "Overview", exact: true },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/dashboard/submissions", label: "Submissions" },
      { href: "/dashboard/invoices", label: "Invoices" },
      { href: "/dashboard/payments", label: "Payments" },
      { href: "/dashboard/bills", label: "Bills (AP)" },
      { href: "/dashboard/bsc-holdbacks", label: "BSC Holdbacks" },
      { href: "/dashboard/remittances", label: "Remittances" },
      { href: "/dashboard/adviser-payments", label: "Adviser Payments" },
    ],
  },
  {
    label: "Masters",
    items: [
      { href: "/dashboard/principals", label: "Principals" },
      { href: "/dashboard/clients", label: "Clients" },
      { href: "/dashboard/advisers", label: "Advisers" },
      { href: "/dashboard/commission-schedules", label: "Commission Schedules" },
    ],
  },
  {
    label: "Ledger",
    items: [
      { href: "/dashboard/accounts", label: "Chart of Accounts" },
      { href: "/dashboard/journals", label: "Journal Entries" },
      { href: "/dashboard/bank-statements", label: "Bank Statements" },
      { href: "/dashboard/periods", label: "Period Management" },
    ],
  },
  {
    label: "Reporting",
    items: [
      { href: "/dashboard/reports", label: "Reports" },
    ],
  },
  {
    label: "Admin",
    items: [
      { href: "/dashboard/users", label: "User Management" },
      { href: "/dashboard/audit-log", label: "Audit Log" },
      { href: "/dashboard/tables", label: "Database Tables" },
      { href: "/dashboard/chat", label: "ASWA Agent" },
    ],
  },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const navContent = (
    <>
      <div className="p-4 border-b border-[var(--color-sidebar-border)]">
        <h2 className="font-semibold text-sm text-[var(--color-sidebar-text-active)]">ASWA Advisory</h2>
        <p className="text-xs text-[var(--color-text-secondary)]">Accounting</p>
      </div>
      <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
        {sections.map((section, si) => (
          <div key={si}>
            {section.label && (
              <div className="pt-3 pb-1 px-3">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-sidebar-section)]">{section.label}</p>
              </div>
            )}
            {section.items.map((item) => {
              const exact = "exact" in item && item.exact;
              const active = exact
                ? pathname === item.href
                : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`block px-3 py-2 rounded text-sm transition-colors ${
                    active
                      ? "bg-[var(--color-sidebar-active-bg)] text-[var(--color-sidebar-text-active)] font-medium border-l-2 border-[var(--color-sidebar-active-border)]"
                      : "text-[var(--color-sidebar-text)] hover:bg-[var(--color-sidebar-hover)] hover:text-[var(--color-sidebar-text-active)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="p-4 border-t border-[var(--color-sidebar-border)] text-xs text-[var(--color-text-secondary)]">
        <div className="flex items-center justify-between">
          <p className="font-medium">ASWA Admin</p>
          <ThemeToggle />
        </div>
        <p className="text-[var(--color-text-muted)]">FY2025 &middot; MPERS</p>
        <button
          onClick={handleLogout}
          className="mt-2 text-xs text-[var(--color-error)] hover:underline"
        >
          Sign out
        </button>
      </div>
    </>
  );

  return (
    <OfflineProvider>
    <div className="flex h-screen">
      {/* Mobile hamburger */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="lg:hidden fixed top-3 left-3 z-50 p-2 rounded bg-[var(--color-surface)] border border-[var(--color-border)] shadow-sm"
        aria-label="Toggle navigation"
        data-print-hide
      >
        <svg className="w-5 h-5 text-[var(--color-text-secondary)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          {sidebarOpen ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          )}
        </svg>
      </button>

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/30 z-40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static z-40 h-full w-56 bg-[var(--color-sidebar-bg)] border-r border-[var(--color-sidebar-border)] flex flex-col transition-transform duration-200
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
      `} data-print-hide>
        {navContent}
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto bg-[var(--color-surface-secondary)] lg:ml-0">
        <OfflineBanner />
        <div className="p-6">{children}</div>
      </main>

      {/* Floating chat bubble */}
      <ChatBubble />
    </div>
    </OfflineProvider>
  );
}
