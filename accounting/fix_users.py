import psycopg2
import subprocess
import json

conn = psycopg2.connect(
    host='127.0.0.1', port=5433,
    dbname='aswa_accounting', user='appuser', password='AswaApp2026!'
)
cur = conn.cursor()

# Show current users
print("=== CURRENT USERS ===")
cur.execute("SELECT id, email, password_hash, display_name, role, is_active FROM users")
for r in cur.fetchall():
    print(f"  id={r[0]}, email={r[1]}, hash={r[2][:30]}..., name={r[3]}, role={r[4]}, active={r[5]}")

# Generate bcrypt hashes using Node.js (bcryptjs is available in the deployed-source)
print("\n=== GENERATING BCRYPT HASHES ===")

# Hash for Aswa@2026! (admin password)
result = subprocess.run(
    ['node', '-e', 'const b=require("bcryptjs"); b.hash("Aswa@2026!", 12).then(h=>console.log(h))'],
    capture_output=True, text=True,
    cwd=r'C:\Users\USER\OneDrive\Desktop\aswa.agent\accounting\deployed-source'
)
admin_hash = result.stdout.strip()
print(f"  Hash for Aswa@2026!: {admin_hash}")

# Hash for Aswa@2026 (workspace password)  
result2 = subprocess.run(
    ['node', '-e', 'const b=require("bcryptjs"); b.hash("Aswa@2026", 12).then(h=>console.log(h))'],
    capture_output=True, text=True,
    cwd=r'C:\Users\USER\OneDrive\Desktop\aswa.agent\accounting\deployed-source'
)
workspace_hash = result2.stdout.strip()
print(f"  Hash for Aswa@2026: {workspace_hash}")

if not admin_hash or not admin_hash.startswith('$2'):
    print(f"  ERROR generating admin hash: {result.stderr}")
    exit(1)
if not workspace_hash or not workspace_hash.startswith('$2'):
    print(f"  ERROR generating workspace hash: {result2.stderr}")
    exit(1)

# Update admin user
print("\n=== UPDATING USERS ===")

# Update user 1: admin@aswaadvisory.com with Aswa@2026!
cur.execute("""
    UPDATE users 
    SET email = 'admin@aswaadvisory.com', 
        password_hash = %s, 
        display_name = 'Admin',
        role = 'admin',
        is_active = true
    WHERE role = 'admin'
    RETURNING id, email, display_name, role
""", (admin_hash,))
row = cur.fetchone()
if row:
    print(f"  Updated admin: id={row[0]}, email={row[1]}, name={row[2]}, role={row[3]}")
else:
    print("  No admin user found to update, inserting new one...")
    cur.execute("""
        INSERT INTO users (id, email, password_hash, display_name, role, is_active, created_at, updated_at)
        VALUES (gen_random_uuid(), 'admin@aswaadvisory.com', %s, 'Admin', 'admin', true, NOW(), NOW())
        RETURNING id, email
    """, (admin_hash,))
    print(f"  Inserted: {cur.fetchone()}")

# Update user 2: workspace@aswaadvisory.com with Aswa@2026
cur.execute("""
    UPDATE users 
    SET email = 'workspace@aswaadvisory.com', 
        password_hash = %s, 
        display_name = 'Workspace',
        role = 'accountant',
        is_active = true
    WHERE role = 'accountant'
    RETURNING id, email, display_name, role
""", (workspace_hash,))
row = cur.fetchone()
if row:
    print(f"  Updated accountant: id={row[0]}, email={row[1]}, name={row[2]}, role={row[3]}")
else:
    print("  No accountant user found to update, inserting new one...")
    cur.execute("""
        INSERT INTO users (id, email, password_hash, display_name, role, is_active, created_at, updated_at)
        VALUES (gen_random_uuid(), 'workspace@aswaadvisory.com', %s, 'Workspace', 'accountant', true, NOW(), NOW())
        RETURNING id, email
    """, (workspace_hash,))
    print(f"  Inserted: {cur.fetchone()}")

conn.commit()

# Verify
print("\n=== UPDATED USERS ===")
cur.execute("SELECT id, email, password_hash, display_name, role, is_active FROM users ORDER BY role")
for r in cur.fetchall():
    print(f"  email={r[1]}, hash={r[2][:40]}..., name={r[3]}, role={r[4]}, active={r[5]}")

conn.close()
print("\nDone! You can now log in with:")
print("  admin@aswaadvisory.com / Aswa@2026!")
print("  workspace@aswaadvisory.com / Aswa@2026")
