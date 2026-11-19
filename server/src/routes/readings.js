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
  try {
    const { rows } = await pool.query(
      `SELECT * FROM readings WHERE user_id = $1
       ORDER BY reading_date DESC, slot`,
      [req.user.id]
    );
    return res.json({ readings: rows.map(toReading) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
