import psycopg2

conn = psycopg2.connect(host='127.0.0.1', port=5433, dbname='aswa_accounting', user='appuser', password='AswaApp2026!')
cur = conn.cursor()

# Get all tables
cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name")
tables = [r[0] for r in cur.fetchall()]

print(f"=== {len(tables)} tables in database ===")
for t in tables:
    cur.execute(f'SELECT count(*) FROM "{t}"')
    count = cur.fetchone()[0]
    print(f"  {t}: {count} rows")

# The Prisma schema expects these table names
prisma_expected = [
    'accounts', 'accounting_periods', 'adviser_payment_items', 'adviser_payments',
    'advisers', 'attachments', 'audit_log', 'bank_statement_documents',
    'bank_statement_lines', 'bills', 'bill_items', 'bsc_holdbacks',
    'budgets', 'clients', 'commission_schedules', 'commission_transfers',
    'gl_mappings', 'invoice_items', 'invoices', 'journal_entries',
    'journal_lines', 'journal_templates', 'payment_allocations', 'payments',
    'principals', 'reconciliations', 'remittance_items', 'remittances',
    'sst_returns', 'submission_lines', 'submissions', 'users'
]

print(f"\n=== Prisma expected tables vs actual ===")
for t in sorted(prisma_expected):
    exists = t in tables
    print(f"  {'OK' if exists else 'MISSING'}: {t}")

# Show tables that exist but are NOT expected by Prisma
extra = [t for t in tables if t not in prisma_expected and t != '_prisma_migrations']
if extra:
    print(f"\n=== Extra tables (in DB but not in Prisma expected list) ===")
    for t in extra:
        print(f"  {t}")

conn.close()
