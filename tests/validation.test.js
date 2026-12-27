'use strict';

const {
  PURPOSE_MIN_LENGTH,
  PURPOSE_MAX_LENGTH,
  validateDueDate,
  validatePurpose,
  validateRequestQuantity,
  computeStockState,
  validateBorrowRequest,
  toCsvCell,
} = require('../lib/validation');

const TODAY = '2026-12-27';
const FUTURE_DATE = '2027-01-10';
const CATEGORIES = ['General', 'Laptops', 'Projectors', 'Audio/Visual'];
const AVAILABLE_EQUIPMENT = {
  id: 1,
  name: 'Dell Latitude 5440',
  category: 'Laptops',
  quantity: 3,
  status: 'available',
};

function makeValidPurposeOfLength(len) {
  const seed = 'Lab presentation for capstone engineering team ';
  return seed.repeat(Math.ceil(len / seed.length)).slice(0, len);
}

describe('lib/validation unit tests', () => {
  it('accepts a valid borrow request and returns normalized values', () => {
    const result = validateBorrowRequest(
      {
        due_date: FUTURE_DATE,
        purpose: '  CS301   capstone demo  ',
        quantity: '2',
        category: 'Laptops',
      },
      {
        equipment: AVAILABLE_EQUIPMENT,
        borrowedQuantity: 0,
        categories: CATEGORIES,
        today: TODAY,
      },
    );

    expect(result.ok).toBe(true);
    expect(result.values).toEqual({
      due_date: FUTURE_DATE,
      purpose: 'CS301 capstone demo',
      quantity: 2,
    });
  });

  it('rejects an unknown or invalid category', () => {
    const result = validateBorrowRequest(
      {
        due_date: FUTURE_DATE,
        purpose: 'Classroom lecture slides',
        quantity: '1',
        category: 'Spacecraft',
      },
      {
        equipment: AVAILABLE_EQUIPMENT,
        categories: CATEGORIES,
        today: TODAY,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('invalid-category');
    expect(result.error).toBe('Please select a valid category.');
  });

  it('rejects missing or unknown equipment', () => {
    const result = validateBorrowRequest(
      {
        due_date: FUTURE_DATE,
        purpose: 'Classroom lecture slides',
        quantity: '1',
      },
      {
        equipment: null,
        today: TODAY,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.code).toBe('not-found');
    expect(result.error).toBe('That equipment item could not be found.');
  });

  it(`rejects purpose at min - 1 (${PURPOSE_MIN_LENGTH - 1} chars)`, () => {
    const result = validatePurpose('Demo');
    expect(result.ok).toBe(false);
    expect(result.error).toBe(
      'Purpose of borrowing must include at least 5 meaningful letters (not just numbers or symbols).',
    );
  });

  it(`accepts purpose at exact min (${PURPOSE_MIN_LENGTH} chars)`, () => {
    const result = validatePurpose('Class');
    expect(result.ok).toBe(true);
    expect(result.value).toBe('Class');
  });

  it(`accepts purpose at exact max (${PURPOSE_MAX_LENGTH} chars)`, () => {
    const input = makeValidPurposeOfLength(PURPOSE_MAX_LENGTH);
    expect(input.length).toBe(PURPOSE_MAX_LENGTH);
    const result = validatePurpose(input);
    expect(result.ok).toBe(true);
    expect(result.value.length).toBeLessThanOrEqual(PURPOSE_MAX_LENGTH);
  });

  it(`rejects purpose at max + 1 (${PURPOSE_MAX_LENGTH + 1} chars)`, () => {
    const input = makeValidPurposeOfLength(PURPOSE_MAX_LENGTH + 1);
    expect(input.length).toBe(PURPOSE_MAX_LENGTH + 1);
    const result = validatePurpose(input);
    expect(result.ok).toBe(false);
    expect(result.error).toBe('Purpose of borrowing must be 300 characters or fewer.');
  });

  it('rejects empty string and spaces-only purpose', () => {
    expect(validatePurpose('')).toEqual({
      ok: false,
      error: 'Purpose of borrowing is required.',
    });
    expect(validatePurpose('     \t  ')).toEqual({
      ok: false,
      error: 'Purpose of borrowing is required.',
    });
  });

  it('trims surrounding whitespace and collapses repeated spaces', () => {
    const result = validatePurpose('   Signal    processing   lab   ');
    expect(result.ok).toBe(true);
    expect(result.value).toBe('Signal processing lab');
  });

  it("accepts Spanish ñ and apostrophes such as O'Brien", () => {
    const result = validatePurpose("O'Brien's Diseño de Señales lab");
    expect(result.ok).toBe(true);
    expect(result.value).toBe("O'Brien's Diseño de Señales lab");
  });

  it('rejects repeated chars and keyboard-row mash (DEF-007) while allowing course codes', () => {
    expect(validatePurpose('zzzzzzz').ok).toBe(false);
    expect(validatePurpose('asdfgh').ok).toBe(false);
    expect(validatePurpose('qwerty').ok).toBe(false);
    expect(validatePurpose('CS301 demo')).toEqual({
      ok: true,
      value: 'CS301 demo',
    });
  });

  it('handles missing body safely without throwing', () => {
    expect(() => validateBorrowRequest(undefined, { today: TODAY })).not.toThrow();
    expect(() => validateBorrowRequest(null, { today: TODAY })).not.toThrow();
    const res = validateBorrowRequest(undefined, { today: TODAY });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('invalid-due-date');
  });

  it('validates due date format, calendar validity, and past dates', () => {
    expect(validateDueDate(TODAY, TODAY)).toEqual({ ok: true, value: TODAY });
    expect(validateDueDate(FUTURE_DATE, TODAY)).toEqual({ ok: true, value: FUTURE_DATE });
    expect(validateDueDate('2026-12-26', TODAY).ok).toBe(false);
    expect(validateDueDate('2027-02-30', TODAY).ok).toBe(false);
    expect(validateDueDate('not-a-date', TODAY).ok).toBe(false);
  });

  it('validates quantity boundaries and rejects non-integers', () => {
    expect(validateRequestQuantity('1')).toEqual({ ok: true, value: 1 });
    expect(validateRequestQuantity('10000')).toEqual({ ok: true, value: 10000 });
    expect(validateRequestQuantity('0').ok).toBe(false);
    expect(validateRequestQuantity('-2').ok).toBe(false);
    expect(validateRequestQuantity('1.5').ok).toBe(false);
    expect(validateRequestQuantity('10001').ok).toBe(false);
    expect(validateRequestQuantity('abc').ok).toBe(false);
  });

  it('calculates multi-unit stock and status transitions accurately', () => {
    expect(computeStockState(3, 2, 'available')).toEqual({
      totalQuantity: 3,
      borrowedQuantity: 2,
      availableQuantity: 1,
      status: 'available',
    });
    expect(computeStockState(3, 3, 'available')).toEqual({
      totalQuantity: 3,
      borrowedQuantity: 3,
      availableQuantity: 0,
      status: 'borrowed',
    });
    expect(computeStockState(3, 1, 'borrowed')).toEqual({
      totalQuantity: 3,
      borrowedQuantity: 1,
      availableQuantity: 2,
      status: 'available',
    });
    expect(computeStockState(2, 0, 'maintenance').status).toBe('maintenance');
    expect(computeStockState(2, 0, 'retired').status).toBe('retired');
  });

  it('neutralizes CSV formula-injection prefixes and escapes quotes', () => {
    expect(toCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(toCsvCell('+1234')).toBe('"\'+1234"');
    expect(toCsvCell('-10+2')).toBe('"\'-10+2"');
    expect(toCsvCell('@cmd')).toBe('"\'@cmd"');
    expect(toCsvCell('  =cmd')).toBe('"\'  =cmd"');
    expect(toCsvCell('Say "hi"\nnow')).toBe('"Say ""hi"" now"');
  });
});
