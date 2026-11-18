const SLOTS = {
  morning: 'Morning',
  after_breakfast: 'After breakfast',
  after_lunch: 'After lunch',
  after_dinner: 'After dinner',
};

function duplicateMessage(slot) {
  const label = SLOTS[slot] || 'selected';
  const article = label.startsWith('A') ? 'an' : 'a';
  return `You already have ${article} ${label} reading for this date.`;
}

function isValidDateString(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
  );
}

function isFutureDate(value) {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;
  return value > todayStr;
}

function validateReading({ date, slot, value }, existing = []) {
  if (value === undefined || value === null || value === '') {
    return 'Please enter a glucose value.';
  }
  const n = Number(value);
  if (!Number.isInteger(n) || n < 40 || n > 600) {
    return 'Value must be between 40 and 600 mg/dl.';
  }
  if (!isValidDateString(date)) {
    return 'Please choose a valid date.';
  }
  if (isFutureDate(date)) {
    return 'Date cannot be in the future.';
  }
  if (!Object.prototype.hasOwnProperty.call(SLOTS, slot)) {
    return 'Please choose a time slot.';
  }
  if (existing.some((r) => r.slot === slot)) {
    return duplicateMessage(slot);
  }
  if (existing.length >= 4) {
    return 'You can add only 4 readings per day.';
  }
  return null;
}

module.exports = { SLOTS, validateReading, duplicateMessage, isValidDateString, isFutureDate };
