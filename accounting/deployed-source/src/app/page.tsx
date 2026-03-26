import Link from "next/link";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <div className="max-w-md w-full space-y-8 text-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            ASWA Advisory
          </h1>
          <p className="mt-2 text-sm text-gray-500">Accounting Portal</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8 space-y-6">
          <p className="text-gray-600 text-sm">
            Financial management for ASWA Advisory Sdn Bhd
          </p>
          <Link
            href="/login"
            className="block w-full rounded-md bg-gray-900 px-4 py-3 text-sm font-medium text-white hover:bg-gray-800 transition-colors text-center"
          >
            Sign In
          </Link>
        </div>

        <p className="text-xs text-gray-400">
          FY2025 &middot; MPERS Compliant
        </p>
      </div>
    </main>
  );
}
