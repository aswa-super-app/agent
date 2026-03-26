import psycopg2

conn = psycopg2.connect(
    host='127.0.0.1', port=5433,
    dbname='aswa_accounting', user='appuser', password='AswaApp2026!'
)
cur = conn.cursor()

# Get ALL tables and their row counts
cur.execute("""
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename
""")
tables = cur.fetchall()

print(f'Total tables in public schema: {len(tables)}')
print()
print(f'{"Table":<40} {"Rows":>8}')
print('-' * 50)

empty_tables = []
populated_tables = []

for (table,) in tables:
    cur.execute(f'SELECT COUNT(*) FROM "{table}"')
    count = cur.fetchone()[0]
    if count > 0:
        populated_tables.append((table, count))
    else:
        empty_tables.append(table)
    marker = '' if count > 0 else ' *** EMPTY ***'
    print(f'{table:<40} {count:>8}{marker}')

print()
print(f'=== SUMMARY ===')
print(f'Populated tables: {len(populated_tables)}')
print(f'Empty tables: {len(empty_tables)}')
print()

if empty_tables:
    print(f'Empty tables that pages depend on:')
    # Map tables to pages
    page_deps = {
        'invoices': ['Invoices page'],
        'invoice_items': ['Invoices page'],
        'payments': ['Payments page'],
        'payment_allocations': ['Payments page'],
        'bills': ['Bills page'],
        'bill_items': ['Bills page'],
        'journal_entries': ['Journals page'],
        'journal_lines': ['Journals page'],
        'commission_schedules': ['Commission Schedules page'],
        'adviser_payments': ['Adviser Payments page'],
        'adviser_payment_items': ['Adviser Payments page'],
        'bsc_holdbacks': ['BSC Holdbacks page'],
        'holdback_releases': ['BSC Holdbacks page'],
        'remittances': ['Remittances page'],
        'remittance_items': ['Remittances page'],
        'bank_statement_lines': ['Bank Statements page'],
        'bank_statement_documents': ['Bank Statements page'],
        'accounting_periods': ['Periods page'],
        'audit_logs': ['Audit Log page'],
        'reconciliations': ['Reports page'],
        'sst_returns': ['Reports page'],
        'budgets': ['Reports page'],
        'journal_templates': ['Journals page'],
        'gl_mappings': ['Accounts page'],
        'attachments': ['Multiple pages'],
        'adviser_rank_histories': ['Advisers page'],
        'commission_transfers': ['Submissions page'],
    }
    for t in empty_tables:
        pages = page_deps.get(t, ['(no direct page mapping)'])
        print(f'  {t:<35} -> {", ".join(pages)}')

# Sample data from populated tables
print()
print('=== SAMPLE DATA FROM POPULATED TABLES ===')
for table, count in populated_tables:
    cur.execute(f'SELECT * FROM "{table}" LIMIT 2')
    rows = cur.fetchall()
    cols = [desc[0] for desc in cur.description]
    print(f'\n--- {table} ({count} rows) ---')
    print(f'  Columns: {", ".join(cols)}')
    for row in rows:
        # Print first few columns to keep readable
        display = dict(zip(cols[:6], row[:6]))
        print(f'  Sample: {display}')

conn.close()
