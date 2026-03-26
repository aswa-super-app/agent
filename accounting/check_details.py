import psycopg2
conn = psycopg2.connect(host='127.0.0.1', port=5433, dbname='aswa_accounting', user='appuser', password='AswaApp2026!')
cur = conn.cursor()

# Check products with commission rates
cur.execute('SELECT product_code, principal_id, product_name, comm_rate_y1, comm_rate_y2, product_bsc FROM products LIMIT 5')
print('=== Products with comm rates ===')
for r in cur.fetchall():
    print(r)

# Check commission_schedules schema
cur.execute("""SELECT column_name, data_type FROM information_schema.columns WHERE table_name='commission_schedules' ORDER BY ordinal_position""")
print()
print('=== commission_schedules columns ===')
for r in cur.fetchall():
    print(r)

# Check what principal data looks like
cur.execute('SELECT id, code, name, submission_count, total_contribution FROM principals LIMIT 5')
print()
print('=== Principals sample ===')
for r in cur.fetchall():
    print(r)

# Check adviser split pcts
cur.execute('SELECT name, current_rank, aa_commission_split_pct, far_commission_split_pct, total_adviser_split_pct, fa_aswa_retention_pct FROM advisers LIMIT 5')
print()
print('=== Advisers with splits ===')
for r in cur.fetchall():
    print(r)

# Check accounting_periods schema
cur.execute("""SELECT column_name, data_type FROM information_schema.columns WHERE table_name='accounting_periods' ORDER BY ordinal_position""")
print()
print('=== accounting_periods columns ===')
for r in cur.fetchall():
    print(r)

# Check submission totals by principal
cur.execute("""
SELECT s.principal_id, COUNT(*) as sub_count, SUM(s.total_contribution) as total_contrib
FROM submissions s 
GROUP BY s.principal_id 
ORDER BY sub_count DESC 
LIMIT 10
""")
print()
print('=== Submissions by principal ===')
for r in cur.fetchall():
    print(r)

# Check submission line products vs product table
cur.execute("""
SELECT sl.product_code, COUNT(*) as line_count 
FROM submission_lines sl 
LEFT JOIN products p ON sl.product_code = p.product_code
WHERE p.product_code IS NULL
GROUP BY sl.product_code
LIMIT 10
""")
print()
print('=== Submission lines with missing products ===')
for r in cur.fetchall():
    print(r)

conn.close()
