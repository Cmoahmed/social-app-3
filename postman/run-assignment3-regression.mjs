import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import newman from 'newman';

// Exercise the exported collections on an isolated server with a disposable inbox.
const dbName = 'social_app_course_test';
const mongo = await MongoMemoryServer.create({ instance: { dbName } });
let server;
try {
  const uri = mongo.getUri(dbName);
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: uri, JWT_SECRET: randomBytes(48).toString('hex'),
    S3_UPLOADS_ENABLED: 'false', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
  });
  const { createApp } = await import('../dist/app.js');
  const { User, Session, Follow, Credential } = await import('../dist/models/index.js');
  await mongoose.connect(uri);
  await Promise.all([User.init(), Session.init(), Follow.init(), Credential.init()]);

  const inbox = new Map();
  const inboxPath = '/__runner_inbox_' + randomBytes(18).toString('hex');
  const app = createApp({
    async sendCredential(email, purpose, token) { inbox.set(`${email}/${purpose}`, token); },
  });
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== inboxPath) return app(req, res);
    const token = inbox.get(`${url.searchParams.get('email')}/${url.searchParams.get('purpose')}`);
    res.writeHead(token ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ token }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const read = name => JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), 'utf8'));
  const environment = (name, overrides) => {
    const env = read(name);
    for (const variable of env.values) {
      if (variable.key in overrides) variable.value = overrides[variable.key];
    }
    return env;
  };
  const run = (label, collection, env) => new Promise((resolve, reject) => {
    newman.run({ collection, environment: env, ignoreRedirects: true }, (error, summary) => {
      if (error) return reject(error);
      const { requests, assertions } = summary.run.stats;
      console.log(`${label}: ${requests.total} requests, ${assertions.total - assertions.failed}/${assertions.total} assertions passed`);
      for (const failure of summary.run.failures) console.error(failure.source?.name, failure.error.message);
      if (summary.run.failures.length) process.exitCode = 1;
      resolve();
    });
  });
  const password = 'Disposable-postman-password-123';
  const assignment1 = read('SocialApp_Assignment.postman_collection');
  assignment1.item = assignment1.item.slice(0, 1);
  const verification = {
    'Verify Alice (set verificationCredential)': ['email', 'verify', 'verificationCredential'],
    'Verify Bob (set otherVerificationCredential)': ['otherEmail', 'verify', 'otherVerificationCredential'],
    'Reset Alice (set resetCredential)': ['email', 'reset', 'resetCredential'],
  };
  for (const folder of assignment1.item[0].item) for (const item of folder.item) {
    if (!(item.name in verification)) continue;
    const [key, purpose, destination] = verification[item.name];
    item.event.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: [
      `pm.sendRequest(pm.environment.get("baseUrl") + "${inboxPath}?purpose=${purpose}&email=" + encodeURIComponent(pm.environment.get("${key}")), (error, response) => { if (error) throw error; pm.environment.set("${destination}", response.json().token); });`,
    ] } });
  }
  await run('Assignment 1', assignment1, environment('SocialApp_Local.postman_environment', {
    baseUrl, email: 'alice@postman.test', username: 'alice', otherEmail: 'bob@postman.test',
    otherUsername: 'bob', password, newPassword: 'Disposable-replacement-password-123',
  }));

  const passwordHash = await bcrypt.hash(password, 10);
  const accounts = { baseUrl };
  for (const key of ['A', 'B', 'C']) {
    const username = `fixture_${key.toLowerCase()}`;
    const email = `${username}@postman.test`;
    await User.create({ email, username, passwordHash, verified: true });
    accounts[`email${key}`] = email;
    accounts[`password${key}`] = password;
  }
  await run('Assignment 2', read('Assignment2_Posts_Comments.postman_collection'),
    environment('Assignment2_Local.postman_environment', accounts));
  const assignment3 = read('Assignment3_SocialApp.postman_collection');
  assignment3.item[0].item = assignment3.item[0].item.filter(folder => !/^0[34]/.test(folder.name));
  await run('Assignment 3 (AWS disabled)', assignment3, environment('Assignment3_Local.postman_environment', accounts));
} finally {
  if (server) {
    const closed = once(server, 'close');
    server.close();
    await closed;
  }
  await mongoose.disconnect();
  await mongo.stop();
}
