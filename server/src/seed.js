require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool, initDb } = require('./db');
const { formatDate } = require('./dates');

const DEMO = { name: 'Demo User', email: 'demo@sweety.app', password: 'Demo1234' };

const SAMPLE_READINGS = [
  { daysAgo: 0, slot: 'morning', value: 98 },
  { daysAgo: 0, slot: 'after_breakfast', value: 142 },
  { daysAgo: 0, slot: 'after_lunch', value: 128 },
  { daysAgo: 1, slot: 'morning', value: 105 },
  { daysAgo: 1, slot: 'after_dinner', value: 131 },
  { daysAgo: 2, slot: 'morning', value: 92 },
  { daysAgo: 2, slot: 'after_breakfast', value: 155 },
  { daysAgo: 2, slot: 'after_lunch', value: 121 },
  { daysAgo: 2, slot: 'after_dinner', value: 118 },
  { daysAgo: 5, slot: 'morning', value: 110 },
  { daysAgo: 5, slot: 'after_lunch', value: 137 },
  { daysAgo: 12, slot: 'morning', value: 101 },
  { daysAgo: 12, slot: 'after_dinner', value: 126 },
  { daysAgo: 35, slot: 'morning', value: 99 },
  { daysAgo: 35, slot: 'after_lunch', value: 133 },
];

function dateDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return formatDate(d);
}

async function main() {
  await initDb();
  const hash = await bcrypt.hash(DEMO.password, 10);
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, password_hash = EXCLUDED.password_hash
     RETURNING id`,
    [DEMO.name, DEMO.email, hash]
  );
  const userId = rows[0].id;
  await pool.query('DELETE FROM readings WHERE user_id = $1', [userId]);
  for (const r of SAMPLE_READINGS) {
    await pool.query(
      'INSERT INTO readings (user_id, reading_date, slot, value_mg_dl) VALUES ($1, $2, $3, $4)',
      [userId, dateDaysAgo(r.daysAgo), r.slot, r.value]
    );
  }
  console.log(`Seeded demo user ${DEMO.email} with ${SAMPLE_READINGS.length} readings.`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
