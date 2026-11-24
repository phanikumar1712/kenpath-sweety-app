const express = require('express');
const { pool } = require('../db');
const { requireAuth } = require('../auth');
const { SLOTS } = require('../validation');
const { formatDate } = require('../dates');

const router = express.Router();
router.use(requireAuth);

function stats(rows) {
  const values = rows.map((r) => r.value_mg_dl);
  if (values.length === 0) {
    return { count: 0, highest: null, lowest: null, average: null };
  }
  const sum = values.reduce((a, b) => a + b, 0);
  return {
    count: values.length,
    highest: Math.max(...values),
    lowest: Math.min(...values),
    average: Math.round((sum / values.length) * 10) / 10,
  };
}

function toReading(row) {
  return {
    id: row.id,
    date: formatDate(row.reading_date),
    slot: row.slot,
    slotLabel: SLOTS[row.slot],
    value: row.value_mg_dl,
  };
}

function monthRange(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(year, month + 1, 0));
  return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
}

router.get('/', async (req, res) => {
  const date = req.query.date;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return res.status(400).json({ error: 'Please choose a valid date.' });
  }
  const [year, month, day] = date.split('-').map(Number);
  const [mtdStart] = monthRange(year, month - 1);
  const [prevStart, prevEnd] = monthRange(year, month - 2);

  try {
    const { rows } = await pool.query(
      `SELECT * FROM readings
       WHERE user_id = $1 AND reading_date >= $2 AND reading_date <= $3
       ORDER BY reading_date, slot`,
      [req.user.id, prevStart, date]
    );
    const dailyRows = rows.filter(
      (r) => formatDate(r.reading_date) === date
    );
    const mtdRows = rows.filter(
      (r) => formatDate(r.reading_date) >= mtdStart
    );
    const monthlyRows = rows.filter(
      (r) =>
        formatDate(r.reading_date) >= prevStart &&
        formatDate(r.reading_date) <= prevEnd
    );
    return res.json({
      date,
      daily: {
        start: date,
        end: date,
        ...stats(dailyRows),
        readings: dailyRows.map(toReading),
      },
      monthToDate: { start: mtdStart, end: date, ...stats(mtdRows) },
      monthly: { start: prevStart, end: prevEnd, ...stats(monthlyRows) },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

module.exports = router;
