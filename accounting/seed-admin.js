const { Client } = require('pg');

// Pre-computed bcrypt hash for 'AswaAdmin2026!' with 12 salt rounds
const ADMIN_HASH = '$2b$12$5FedIaMpbYNwQTgH6A.3O.h5TAGNIMPmdg4d6Fn.IMa2tSXChbxgu';

async function main() {
  const c = new Client({
    host: '127.0.0.1',
    port: 15432,
    database: 'aswa_accounting',
    user: 'appuser',
    password: 'AswaApp2026!'
  });

  await c.connect();
  console.log('Connected to PostgreSQL via Cloud SQL Proxy');

  // Check table structure
  const cols = await c.query(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position"
  );
  console.log('\nUsers table columns:');
  cols.rows.forEach(r => console.log('  ' + r.column_name + ' (' + r.data_type + ')'));

  // Check user count
  const count = await c.query('SELECT count(*) FROM users');
  console.log('\nCurrent user count:', count.rows[0].count);

  // Check adviser count
  const advCount = await c.query('SELECT count(*) FROM advisers');
  console.log('Adviser count:', advCount.rows[0].count);

  // If no users exist, create admin
  if (parseInt(count.rows[0].count) === 0) {
    console.log('\n==> No users found. Creating admin user...');
    const insertResult = await c.query(
      `INSERT INTO users (id, email, password_hash, display_name, role, is_active, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, true, NOW(), NOW())
       RETURNING id, email, role`,
      ['admin@aswaadvisory.com', ADMIN_HASH, 'ASWA Admin', 'admin']
    );
    console.log('==> Admin user created:', insertResult.rows[0]);
    console.log('\nLogin credentials:');
    console.log('  Email: admin@aswaadvisory.com');
    console.log('  Password: AswaAdmin2026!');
  } else {
    console.log('\nUsers already exist:');
    const users = await c.query('SELECT id, email, role, is_active FROM users');
    users.rows.forEach(r => console.log('  ', r));
  }

  await c.end();
  console.log('\nDone.');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
