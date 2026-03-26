import psycopg2, json

conn = psycopg2.connect(
    host="127.0.0.1", port=5433,
    dbname="aswa_accounting", user="appuser", password="AswaApp2026!"
)
cur = conn.cursor()
cur.execute("SELECT email, password_hash FROM users ORDER BY email")
data = [{"email": r[0], "hash": r[1]} for r in cur.fetchall()]
cur.close()
conn.close()

with open("user_hashes.json", "w") as f:
    json.dump(data, f)
print("Wrote", len(data), "records to user_hashes.json")
