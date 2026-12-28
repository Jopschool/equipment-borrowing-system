'use strict';

// Usage:
//   DEMO_ADMIN_PASSWORD=... DEMO_CUSTODIAN_PASSWORD=... DEMO_STUDENT_PASSWORD=... npm run prep:demo
// Resets the SQLite database to a clean, presentation-ready demo dataset.
// Passwords are never hardcoded; provide them via environment variables.
require('dotenv').config();

const {
  db,
  ROLES,
  MIN_PASSWORD_LENGTH,
  createUser,
} = require('../config/database');

const DEMO_USERS = [
  {
    username: process.env.DEMO_ADMIN_USERNAME || 'admin',
    passwordEnv: 'DEMO_ADMIN_PASSWORD',
    role: ROLES.ADMIN,
    email: process.env.DEMO_ADMIN_EMAIL || 'admin@campus.edu',
  },
  {
    username: process.env.DEMO_CUSTODIAN_USERNAME || 'custodian',
    passwordEnv: 'DEMO_CUSTODIAN_PASSWORD',
    role: ROLES.CUSTODIAN,
    email: process.env.DEMO_CUSTODIAN_EMAIL || 'custodian@campus.edu',
  },
  {
    username: process.env.DEMO_STUDENT_USERNAME || 'student_demo',
    passwordEnv: 'DEMO_STUDENT_PASSWORD',
    role: ROLES.BORROWER,
    email: process.env.DEMO_STUDENT_EMAIL || 'student.demo@campus.edu',
  },
];

const DEMO_EQUIPMENT = [
  {
    name: 'Epson EB-X51 HD Projector',
    description: '3800-lumen XGA HDMI projector for classrooms and presentations',
    category: 'Projectors',
    quantity: 2,
    status: 'available',
  },
  {
    name: 'Dell Latitude 5420 Laptop',
    description: '14-inch business laptop with charger and carrying sleeve',
    category: 'Laptops',
    quantity: 3,
    status: 'available',
  },
  {
    name: 'Shure Wireless Microphone Kit',
    description: 'Dual handheld UHF wireless microphone set with receiver',
    category: 'Audio/Visual',
    quantity: 2,
    status: 'available',
  },
  {
    name: 'Arduino Uno Starter Kit',
    description: 'Microcontroller kit with breadboard, jumper wires, and sensors',
    category: 'Electronics',
    quantity: 4,
    status: 'available',
  },
  {
    name: 'Canon EOS M50 Camera',
    description: 'Mirrorless 4K camera kit (currently undergoing sensor cleaning)',
    category: 'Audio/Visual',
    quantity: 1,
    status: 'maintenance',
  },
];

function clearDatabase() {
  const hasTable = (name) => Boolean(
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );

  const resetTx = db.transaction(() => {
    db.prepare('DELETE FROM requests').run();
    db.prepare('DELETE FROM equipment').run();
    db.prepare('DELETE FROM users').run();

    if (hasTable('sessions')) {
      db.prepare('DELETE FROM sessions').run();
    }

    if (hasTable('sqlite_sequence')) {
      db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('requests', 'equipment', 'users')").run();
    }
  });

  resetTx();
}

async function prepDemo() {
  const missingOrShort = [];
  for (const spec of DEMO_USERS) {
    const pw = process.env[spec.passwordEnv];
    if (typeof pw !== 'string' || pw.length < MIN_PASSWORD_LENGTH) {
      missingOrShort.push(spec.passwordEnv);
    }
  }
  if (missingOrShort.length > 0) {
    console.error(
      `Missing or too-short demo password env var(s) (min ${MIN_PASSWORD_LENGTH} chars): ${missingOrShort.join(', ')}`,
    );
    process.exit(1);
  }

  console.log('Resetting database for demo presentation...');
  clearDatabase();

  // Create users via config/database.js createUser() so bcrypt rounds and constraints match live app.
  const createdUsers = {};
  for (const spec of DEMO_USERS) {
    const user = await createUser(spec.username, process.env[spec.passwordEnv], spec.role, spec.email);
    createdUsers[user.username] = user;
  }

  // Insert equipment and sample borrowing records atomically.
  const seedData = db.transaction(() => {
    const insertEquipment = db.prepare(`
      INSERT INTO equipment (name, description, category, quantity, status)
      VALUES (?, ?, ?, ?, ?)
    `);

    const equipmentIds = {};
    for (const item of DEMO_EQUIPMENT) {
      const info = insertEquipment.run(
        item.name,
        item.description,
        item.category,
        item.quantity,
        item.status,
      );
      equipmentIds[item.name] = Number(info.lastInsertRowid);
    }

    const studentId = createdUsers.student_demo.id;

    // 1. Completed returned loan for /history and CSV export.
    db.prepare(`
      INSERT INTO requests (user_id, equipment_id, status, requested_at, due_date, returned_at, purpose, quantity)
      VALUES (?, ?, 'returned', datetime('now', '-7 days'), date('now', '-4 days'), datetime('now', '-5 days'), ?, ?)
    `).run(
      studentId,
      equipmentIds['Shure Wireless Microphone Kit'],
      'BSIT department seminar audio setup',
      1,
    );

    // 2. Active approved overdue loan (due 2 days ago) so Dashboard shows 1 overdue alert
    //    and Dell Latitude 5420 Laptop shows 2/3 available stock.
    db.prepare(`
      INSERT INTO requests (user_id, equipment_id, status, requested_at, due_date, returned_at, purpose, quantity)
      VALUES (?, ?, 'approved', datetime('now', '-5 days'), date('now', '-2 days'), NULL, ?, ?)
    `).run(
      studentId,
      equipmentIds['Dell Latitude 5420 Laptop'],
      'Capstone system testing in Lab 2',
      1,
    );
  });

  seedData();

  // Print concise verification summary.
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const equipmentRows = db.prepare(`
    SELECT e.id, e.name, e.category, e.quantity, e.status,
           COALESCE((
             SELECT SUM(r.quantity) FROM requests r
             WHERE r.equipment_id = e.id AND r.status = 'approved'
           ), 0) AS borrowed
    FROM equipment e
    ORDER BY e.id
  `).all();
  const overdueCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM requests
    WHERE status = 'approved' AND due_date < date('now')
  `).get().count;
  const returnedCount = db.prepare(`
    SELECT COUNT(*) AS count FROM requests WHERE status = 'returned'
  `).get().count;

  console.log('\nDemo database ready!');
  console.log(`- Users seeded: ${userCount}`);
  for (const spec of DEMO_USERS) {
    console.log(`    ${spec.username} (${spec.role}) — ${spec.email}`);
  }
  console.log(`- Equipment seeded: ${equipmentRows.length}`);
  for (const item of equipmentRows) {
    const avail = Math.max(0, item.quantity - item.borrowed);
    console.log(`    [${item.id}] ${item.name} | ${item.category} | ${avail}/${item.quantity} avail | ${item.status}`);
  }
  console.log(`- Requests seeded: ${overdueCount} active overdue, ${returnedCount} returned`);
}

prepDemo().catch((err) => {
  console.error('Failed to prepare demo database:', err);
  process.exit(1);
});
