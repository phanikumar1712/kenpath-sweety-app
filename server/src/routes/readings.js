const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../auth');
const { SLOTS, validateReading, duplicateMessage } = require('../validation');
const { formatDate } = require('../dates');

const router = express.Router();
router.use(requireAuth);

function toReading(row) {
  return {
    id: row.id,
    date: formatDate(row.reading_date),
    slot: row.slot,
    slotLabel: SLOTS[row.slot],
    value: row.value_mg_dl,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.get('/', async (req, res) => {
  const { date } = req.query;
  try {
    const where = ['user_id = $1'];
    const params = [req.user.id];
    if (date) {
      where.push('reading_date = $2');
      params.push(date);
    }
    const { rows } = await pool.query(
      `SELECT * FROM readings WHERE ${where.join(' AND ')}
       ORDER BY reading_date DESC, slot`,
      params
    );
    return res.json({ readings: rows.map(toReading) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

async function readingsForDate(userId, date) {
  const { rows } = await pool.query(
    'SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2',
    [userId, date]
  );
  return rows;
}

router.post('/', async (req, res) => {
  const { date, slot, value } = req.body || {};
  try {
    const existing = await readingsForDate(req.user.id, date);
    const error = validateReading({ date, slot, value }, existing);
    if (error) return res.status(400).json({ error });
    const { rows } = await pool.query(
      `INSERT INTO readings (user_id, reading_date, slot, value_mg_dl)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.user.id, date, slot, Number(value)]
    );
    return res.status(201).json({ reading: toReading(rows[0]) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(400).json({
        error: duplicateMessage(slot),
      });
    }
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
