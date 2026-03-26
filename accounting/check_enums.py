import psycopg2

conn = psycopg2.connect(
    host="127.0.0.1",
    port=5433,
    dbname="aswa_accounting",
    user="appuser",
    password="AswaApp2026!"
)
cur = conn.cursor()

# Check PostgreSQL enum types
print("=== PostgreSQL ENUM Types ===")
cur.execute("""
    SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder)
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'public'
    GROUP BY t.typname
    ORDER BY t.typname
""")
enums = cur.fetchall()
if enums:
    for name, labels in enums:
        print(f"  {name}: {labels}")
else:
    print("  NO ENUM TYPES FOUND!")

# Check column data types for enum-like columns
print("\n=== Column Types for Enum Fields ===")
enum_columns = [
    ("bills", "status"),
    ("submissions", "selling_adviser_rank"),
    ("submissions", "coverage_frequency"),
    ("submissions", "commission_status"),
    ("advisers", "current_rank"),
    ("advisers", "override_role"),
    ("clients", "category"),
    ("invoices", "status"),
    ("invoices", "document_type"),
    ("invoices", "remittance_status"),
    ("payments", "method"),
    ("payments", "status"),
    ("payments", "bank_code"),
    ("payments", "payment_category"),
    ("journal_entries", "status"),
    ("accounting_periods", "status"),
    ("accounts", "type"),
    ("commission_schedules", "coverage_frequency"),
]

for table, col in enum_columns:
    cur.execute("""
        SELECT data_type, udt_name
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = %s AND column_name = %s
    """, (table, col))
    row = cur.fetchone()
    if row:
        print(f"  {table}.{col}: data_type={row[0]}, udt_name={row[1]}")
    else:
        print(f"  {table}.{col}: COLUMN NOT FOUND!")

# Check if any constraints or indexes are missing
print("\n=== Unique Constraints ===")
cur.execute("""
    SELECT tc.table_name, kcu.column_name, tc.constraint_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name
    WHERE tc.table_schema = 'public' AND tc.constraint_type = 'UNIQUE'
    ORDER BY tc.table_name, kcu.column_name
""")
for row in cur.fetchall():
    print(f"  {row[0]}.{row[1]} ({row[2]})")

cur.close()
conn.close()
