'use strict';

const path = require('path');
const dotenv = require('dotenv');

const testEnv = dotenv.config({
  path: path.resolve(__dirname, '.env.test'),
  override: true,
}).parsed || {};

module.exports = {
  test: {
    globals: true,
    environment: 'node',
    fileParallelism: false,
    globalSetup: ['./tests/setup/reset-test-db.js'],
    testTimeout: 15000,
    hookTimeout: 15000,
    env: {
      NODE_ENV: testEnv.NODE_ENV || 'test',
      SESSION_SECRET: testEnv.SESSION_SECRET || process.env.SESSION_SECRET,
      DB_PATH: testEnv.DB_PATH || process.env.DB_PATH,
    },
  },
};
