'use strict';

const request = require('supertest');
const app = require('../../app');

async function csrfFrom(agent, urlPath = '/login') {
  const res = await agent.get(urlPath);
  const match = res.text && res.text.match(/name="_csrf"\s+value="([^"]+)"/);
  if (!match) {
    throw new Error(`Could not find hidden _csrf input on ${urlPath} (status ${res.status})`);
  }
  return match[1];
}

async function loginAs(identifier, password = 'test-password') {
  const agent = request.agent(app);
  const csrf = await csrfFrom(agent, '/login');
  const res = await agent
    .post('/login')
    .type('form')
    .send({
      _csrf: csrf,
      username: identifier,
      password,
    });

  if (![302, 303].includes(res.status)) {
    throw new Error(`Login failed for ${identifier}: expected 302/303, got ${res.status}`);
  }
  return agent;
}

module.exports = { csrfFrom, loginAs };
