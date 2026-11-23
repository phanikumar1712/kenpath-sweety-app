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
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const offset = (page - 1) * limit;
  try {
    const where = ['user_id = $1'];
    const params = [req.user.id];
    if (date) {
      where.push('reading_date = $2');
      params.push(date);
    }
    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total FROM readings WHERE ${where.join(' AND ')}`,
      params
    );
    const total = countResult.rows[0].total;
    const { rows } = await pool.query(
      `SELECT * FROM readings WHERE ${where.join(' AND ')}
       ORDER BY reading_date DESC, slot
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );
    return res.json({
      readings: rows.map(toReading),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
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

router.put('/:id', async (req, res) => {
  const { date, slot, value } = req.body || {};
  try {
    const { rows: found } = await pool.query(
      'SELECT * FROM readings WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    const current = found[0];
    if (!current) {
      return res.status(404).json({ error: 'Reading not found.' });
    }
    const newDate = date || formatDate(current.reading_date);
    const newSlot = slot || current.slot;
    const { rows: peers } = await pool.query(
      'SELECT slot FROM readings WHERE user_id = $1 AND reading_date = $2 AND id <> $3',
      [req.user.id, newDate, req.params.id]
    );
    const error = validateReading(
      { date: newDate, slot: newSlot, value: value === undefined ? current.value_mg_dl : value },
      peers
    );
    if (error) return res.status(400).json({ error });
    const { rows } = await pool.query(
      `UPDATE readings SET reading_date = $1, slot = $2, value_mg_dl = $3, updated_at = NOW()
       WHERE id = $4 AND user_id = $5 RETURNING *`,
      [newDate, newSlot, Number(value === undefined ? current.value_mg_dl : value), req.params.id, req.user.id]
    );
    return res.json({ reading: toReading(rows[0]) });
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

router.delete('/:id', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM readings WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!rowCount) {
      return res.status(404).json({ error: 'Reading not found.' });
    }
    return res.status(204).send();
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
