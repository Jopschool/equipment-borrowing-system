'use strict';

const PURPOSE_MIN_LENGTH = 5;
const PURPOSE_MAX_LENGTH = 300;
const QUANTITY_MIN = 1;
const QUANTITY_MAX = 10000;

const KEYBOARD_ROWS = Object.freeze([
  'qwertyuiop',
  'asdfghjkl',
  'zxcvbnm',
]);

function toId(value) {
  const str = String(value ?? '');
  return /^\d+$/.test(str) && Number(str) > 0 ? Number(str) : null;
}

function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function hasKeyboardRowMash(text) {
  const tokens = text.toLowerCase().match(/\p{L}{5,}/gu) || [];
  for (const token of tokens) {
    for (const row of KEYBOARD_ROWS) {
      const reversed = row.split('').reverse().join('');
      for (let i = 0; i <= token.length - 5; i += 1) {
        const chunk = token.slice(i, i + 5);
        if (row.includes(chunk) || reversed.includes(chunk)) {
          return true;
        }
      }
    }
  }
  return false;
}

function validateDueDate(value, today = getTodayIsoDate()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return { ok: false, error: 'Please select a valid due date (YYYY-MM-DD).' };
  }
  const trimmed = value.trim();
  const date = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== trimmed) {
    return { ok: false, error: 'Please select a valid calendar due date.' };
  }
  if (trimmed < today) {
    return { ok: false, error: 'Due date cannot be in the past. Please choose today or a future date.' };
  }
  return { ok: true, value: trimmed };
}

function validatePurpose(raw) {
  const cleaned = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return { ok: false, error: 'Purpose of borrowing is required.' };
  }
  if (cleaned.length > PURPOSE_MAX_LENGTH) {
    return { ok: false, error: `Purpose of borrowing must be ${PURPOSE_MAX_LENGTH} characters or fewer.` };
  }
  const letters = cleaned.match(/\p{L}/gu) || [];
  if (cleaned.length < PURPOSE_MIN_LENGTH || letters.length < PURPOSE_MIN_LENGTH) {
    return {
      ok: false,
      error: `Purpose of borrowing must include at least ${PURPOSE_MIN_LENGTH} meaningful letters (not just numbers or symbols).`,
    };
  }
  const uniqueLetters = new Set(letters.map((ch) => ch.toLowerCase()));
  if (uniqueLetters.size < 3 || /(.)\1{4,}/i.test(cleaned) || hasKeyboardRowMash(cleaned)) {
    return {
      ok: false,
      error: 'Please enter a clear, meaningful purpose of borrowing (avoid repeated characters or gibberish).',
    };
  }
  return { ok: true, value: cleaned };
}

function validateRequestQuantity(raw) {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) {
    return { ok: false, error: 'Requested quantity must be a whole number greater than 0.' };
  }
  const qty = Number(str);
  if (!Number.isSafeInteger(qty) || qty < QUANTITY_MIN || qty > QUANTITY_MAX) {
    return { ok: false, error: `Requested quantity must be at least ${QUANTITY_MIN}.` };
  }
  return { ok: true, value: qty };
}

function computeStockState(totalQuantity, borrowedQuantity, currentStatus = 'available') {
  const total = Math.max(0, Number(totalQuantity) || 0);
  const borrowed = Math.max(0, Number(borrowedQuantity) || 0);
  const available = Math.max(0, total - borrowed);
  let status = currentStatus;

  if (currentStatus === 'available' || currentStatus === 'borrowed') {
    status = available <= 0 ? 'borrowed' : 'available';
  }

  return {
    totalQuantity: total,
    borrowedQuantity: borrowed,
    availableQuantity: available,
    status,
  };
}

function validateBorrowRequest(body, options = {}) {
  const safeBody = body && typeof body === 'object' ? body : {};
  const today = options.today || getTodayIsoDate();

  if (options.categories && Array.isArray(options.categories) && safeBody.category !== undefined) {
    const requestedCategory = String(safeBody.category || '').trim();
    if (!options.categories.includes(requestedCategory)) {
      return { ok: false, code: 'invalid-category', error: 'Please select a valid category.' };
    }
  }

  if (options.equipment === null) {
    return { ok: false, code: 'not-found', error: 'That equipment item could not be found.' };
  }

  const dueDateCheck = validateDueDate(safeBody.due_date, today);
  if (!dueDateCheck.ok) {
    return { ok: false, code: 'invalid-due-date', error: dueDateCheck.error };
  }

  const purposeCheck = validatePurpose(safeBody.purpose);
  if (!purposeCheck.ok) {
    return { ok: false, code: 'invalid-purpose', error: purposeCheck.error };
  }

  const qtyCheck = validateRequestQuantity(safeBody.quantity);
  if (!qtyCheck.ok) {
    return { ok: false, code: 'invalid-quantity', error: qtyCheck.error };
  }

  if (options.equipment) {
    const stock = computeStockState(
      options.equipment.quantity,
      options.borrowedQuantity || 0,
      options.equipment.status,
    );
    if (options.equipment.status !== 'available' || stock.availableQuantity <= 0) {
      return { ok: false, code: 'unavailable', error: 'That equipment is no longer available.' };
    }
    if (options.activeRequestExists) {
      return {
        ok: false,
        code: 'duplicate',
        error: 'You already have an active request or loan for that equipment.',
      };
    }
    if (qtyCheck.value > stock.availableQuantity) {
      const unitWord = stock.availableQuantity === 1 ? 'unit is' : 'units are';
      return {
        ok: false,
        code: 'insufficient-stock',
        error: `Requested quantity exceeds available stock. Only ${stock.availableQuantity} ${unitWord} available for "${options.equipment.name}".`,
      };
    }
  }

  return {
    ok: true,
    values: {
      due_date: dueDateCheck.value,
      purpose: purposeCheck.value,
      quantity: qtyCheck.value,
    },
  };
}

// Sanitize a single CSV field: neutralize spreadsheet formula prefixes and quote safely.
function toCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  str = str.replace(/\r\n|\r|\n/g, ' ');
  if (/^[\t ]*[=+\-@]/.test(str) || str.startsWith('\t')) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

module.exports = {
  PURPOSE_MIN_LENGTH,
  PURPOSE_MAX_LENGTH,
  QUANTITY_MIN,
  QUANTITY_MAX,
  toId,
  getTodayIsoDate,
  hasKeyboardRowMash,
  validateDueDate,
  validatePurpose,
  validateRequestQuantity,
  computeStockState,
  validateBorrowRequest,
  toCsvCell,
};
