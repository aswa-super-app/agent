import Link from "next/link";

const reports = [
  // --- Statutory Reports ---
  {
    name: "Trial Balance",
    description: "Account balances before adjustments",
    href: "/dashboard/reports/trial-balance",
    category: "Statutory",
  },
  {
    name: "Profit & Loss",
    description: "Revenue and expenses for the period",
    href: "/dashboard/reports/pnl",
    category: "Statutory",
  },
  {
    name: "Balance Sheet",
    description: "Assets, liabilities, and equity position",
    href: "/dashboard/reports/balance-sheet",
    category: "Statutory",
  },
  {
    name: "Statement of Changes in Equity",
    description: "Movement in equity components — MPERS Section 6",
    href: "/dashboard/reports/equity-changes",
    category: "Statutory",
  },
  {
    name: "Cash Flow Statement",
    description: "Cash inflows and outflows — indirect method",
    href: "/dashboard/reports/cash-flow",
    category: "Statutory",
  },
  // --- Core Operational ---
  {
    name: "General Ledger",
    description: "Detailed account transaction history",
    href: "/dashboard/reports/general-ledger",
    category: "Core Operational",
  },
  {
    name: "General Journal",
    description: "Complete listing of all journal entries",
    href: "/dashboard/reports/general-journal",
    category: "Core Operational",
  },
  // --- Receivables & Payables ---
  {
    name: "AR Aging",
    description: "Outstanding receivables by age",
    href: "/dashboard/reports/ar-aging",
    category: "Receivables & Payables",
  },
  {
    name: "AP Aging",
    description: "Outstanding payables by age",
    href: "/dashboard/reports/ap-aging",
    category: "Receivables & Payables",
  },
  {
    name: "Customer Statement",
    description: "Invoice and payment history per client",
    href: "/dashboard/reports/customer-statement",
    category: "Receivables & Payables",
  },
  {
    name: "Vendor Statement",
    description: "Bill and payment history per vendor",
    href: "/dashboard/reports/vendor-statement",
    category: "Receivables & Payables",
  },
  // --- Cash & Banking ---
  {
    name: "Bank Reconciliation",
    description: "GL cash balance vs bank statement",
    href: "/dashboard/reports/bank-reconciliation",
    category: "Cash & Banking",
  },
  // --- Insurance & Trust ---
  {
    name: "Trust Fund Summary",
    description: "RHB Client Trust balance, movements, and surplus",
    href: "/dashboard/reports/trust-fund",
    category: "Insurance & Trust",
  },
  {
    name: "Trust Reconciliation",
    description: "Reconcile trust account GL vs bank records",
    href: "/dashboard/reports/trust-reconciliation",
    category: "Insurance & Trust",
  },
  {
    name: "SST Register",
    description: "SST output (collected) vs input (paid) by period",
    href: "/dashboard/reports/sst-register",
    category: "Insurance & Trust",
  },
  {
    name: "Bordereaux",
    description: "Premium and commission production detail by principal",
    href: "/dashboard/reports/bordereaux",
    category: "Insurance & Trust",
  },
  {
    name: "Production Report",
    description: "Submission and commission production summary",
    href: "/dashboard/reports/production",
    category: "Insurance & Trust",
  },
  {
    name: "Adviser Statement",
    description: "Commission payable breakdown per adviser",
    href: "/dashboard/reports/adviser-statement",
    category: "Insurance & Trust",
  },
];

export default function ReportsPage() {
  const categories = ["Statutory", "Core Operational", "Receivables & Payables", "Cash & Banking", "Insurance & Trust"];

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold text-gray-900">Reports</h1>

      {categories.map((cat) => {
        const catReports = reports.filter((r) => r.category === cat);
        if (catReports.length === 0) return null;
        return (
          <section key={cat}>
            <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">{cat}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {catReports.map((r) => (
                <Link
                  key={r.name}
                  href={r.href}
                  className="bg-white border border-gray-200 rounded-lg p-5 hover:border-gray-400 transition-colors group"
                >
                  <h3 className="font-medium text-gray-900 group-hover:text-gray-700">
                    {r.name}
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">{r.description}</p>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
