import psycopg2

conn = psycopg2.connect(host='127.0.0.1', port=5433, dbname='aswa_accounting', user='appuser', password='AswaApp2026!')
cur = conn.cursor()

# Check table owner and privileges
cur.execute("""
    SELECT t.tablename, t.tableowner, 
           has_table_privilege('appuser', t.schemaname || '.' || t.tablename, 'SELECT') as can_select,
           has_table_privilege('appuser', t.schemaname || '.' || t.tablename, 'INSERT') as can_insert,
           has_table_privilege('appuser', t.schemaname || '.' || t.tablename, 'UPDATE') as can_update,
           has_table_privilege('appuser', t.schemaname || '.' || t.tablename, 'DELETE') as can_delete
    FROM pg_tables t 
    WHERE t.schemaname = 'public' 
    ORDER BY t.tablename
""")

print(f"{'Table':<30} {'Owner':<15} {'SELECT':>7} {'INSERT':>7} {'UPDATE':>7} {'DELETE':>7}")
print("=" * 85)
for r in cur.fetchall():
    name, owner, sel, ins, upd, dl = r
    print(f"{name:<30} {owner:<15} {str(sel):>7} {str(ins):>7} {str(upd):>7} {str(dl):>7}")

# Also check search_path
cur.execute("SHOW search_path")
print(f"\nsearch_path: {cur.fetchone()[0]}")

# Check if _prisma_migrations exists
cur.execute("SELECT EXISTS(SELECT 1 FROM information_schema.tables WHERE table_name='_prisma_migrations')")
print(f"_prisma_migrations exists: {cur.fetchone()[0]}")

conn.close()
