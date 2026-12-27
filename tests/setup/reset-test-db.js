'use strict';

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const ROOT = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(ROOT, '.env.test'), override: true });

function assertSafeTestDbPath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') {
    throw new Error('Refusing to reset DB: DB_PATH is not set in .env.test.');
  }
  const resolved = path.resolve(ROOT, rawPath);
  const prodDb = path.resolve(ROOT, 'data', 'equipment.db');
  const baseName = path.basename(resolved).toLowerCase();

  if (resolved.toLowerCase() === prodDb.toLowerCase()) {
    throw new Error(`SAFETY GUARD: Refusing to reset production DB (${resolved}).`);
  }
  if (!baseName.includes('test')) {
    throw new Error(`SAFETY GUARD: Test DB filename must include "test" (got ${resolved}).`);
  }
  return resolved;
}

function futureDate(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().slice(0, 10);
}

module.exports = async function setup() {
  const testDbPath = assertSafeTestDbPath(process.env.DB_PATH);
  process.env.DB_PATH = testDbPath;

  for (const suffix of ['', '-shm', '-wal']) {
    const file = testDbPath + suffix;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }

  // Clear cached database module so schema always initializes cleanly against testDbPath.
  const dbModulePath = require.resolve('../../config/database');
  delete require.cache[dbModulePath];
  const { db, ROLES, createUser } = require('../../config/database');

  try {
    // Seed invented test accounts only.
    const b1 = await createUser('b1', 'test-password', ROLES.BORROWER, 'b1@test.campus.edu');
    await createUser('b2', 'test-password', ROLES.BORROWER, 'b2@test.campus.edu');
    await createUser('c1', 'test-password', ROLES.CUSTODIAN, 'c1@test.campus.edu');
    await createUser('admin', 'test-password', ROLES.ADMIN, 'admin@test.campus.edu');

    // Seed deterministic equipment catalog (IDs 1..4).
    const insertEquipment = db.prepare(`
      INSERT INTO equipment (id, name, description, category, quantity, status)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertEquipment.run(1, 'Dell Latitude 5440', '14-inch lab laptop', 'Laptops', 3, 'available');
    insertEquipment.run(2, 'Epson EB-X49 Projector', 'Classroom HDMI projector', 'Projectors', 2, 'available');
    insertEquipment.run(3, 'Shure SM58 Microphone', 'Dynamic vocal mic', 'Audio/Visual', 4, 'available');
    insertEquipment.run(4, 'Arduino Uno Kit', 'Under calibration', 'Electronics', 1, 'maintenance');

    // Seed a known borrower-1 request with ID 7 for ownership & cross-account tests.
    // b2 intentionally has zero requests so the empty-state test can assert cleanly.
    db.prepare(`
      INSERT INTO requests (id, user_id, equipment_id, status, due_date, purpose, quantity)
      VALUES (7, ?, 2, 'pending', ?, ?, 1)
    `).run(b1.id, futureDate(10), 'Capstone projector defense');
  } finally {
    db.close();
    delete require.cache[dbModulePath];
  }
};
