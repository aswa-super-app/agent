import psycopg2

conn = psycopg2.connect(
    host="127.0.0.1",
    port=5433,
    dbname="aswa_accounting",
    user="appuser",
    password="AswaApp2026!"
)
cur = conn.cursor()

# Check ALL constraints
print("=== ALL CONSTRAINTS ===")
cur.execute("""
    SELECT tc.table_name, tc.constraint_type, tc.constraint_name,
           string_agg(kcu.column_name, ', ' ORDER BY kcu.ordinal_position)
    FROM information_schema.table_constraints tc
    LEFT JOIN information_schema.key_column_usage kcu
        ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
    WHERE tc.table_schema = 'public'
    GROUP BY tc.table_name, tc.constraint_type, tc.constraint_name
    ORDER BY tc.table_name, tc.constraint_type
""")
for row in cur.fetchall():
    print(f"  {row[0]:30s} {row[1]:15s} {row[2]:50s} cols={row[3]}")

# Check indexes
print("\n=== ALL INDEXES ===")
cur.execute("""
    SELECT tablename, indexname, indexdef 
    FROM pg_indexes 
    WHERE schemaname = 'public'
    ORDER BY tablename, indexname
""")
for row in cur.fetchall():
    print(f"  {row[0]:30s} {row[1]:50s}")
    print(f"    {row[2]}")

# Check exact table names with case
print("\n=== EXACT TABLE NAMES (case check) ===")
cur.execute("""
    SELECT table_name, table_type 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name
""")
for row in cur.fetchall():
    print(f"  '{row[0]}' ({row[1]})")

# Check if there's a _prisma_migrations table in ANY schema
print("\n=== SEARCH FOR _prisma_migrations IN ALL SCHEMAS ===")
cur.execute("""
    SELECT table_schema, table_name 
    FROM information_schema.tables 
    WHERE table_name LIKE '%prisma%'
""")
rows = cur.fetchall()
if rows:
    for row in rows:
        print(f"  {row[0]}.{row[1]}")
else:
    print("  NOT FOUND in any schema")

cur.close()
conn.close()
