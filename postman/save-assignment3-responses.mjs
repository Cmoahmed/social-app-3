import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, STATUS_CODES } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import newman from 'newman';

const collectionFile = new URL('./Assignment3_SocialApp.postman_collection.json', import.meta.url);
const outputFile = new URL('./Assignment3_SocialApp_Saved_Responses.postman_collection.json', import.meta.url);
const collection = JSON.parse(await readFile(collectionFile, 'utf8'));
const runtime = structuredClone(collection);
const dbName = 'social_app_course_test';
const fixtureDir = await mkdtemp(join(tmpdir(), 'assignment3-postman-'));
const expected = new Map();
let mongo;
let server;

try {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=', 'base64');
  const files = {
    'Upload valid profile picture': ['profile.png', png],
    'Anonymous picture upload': ['profile.png', png],
    'Unsupported profile file': ['invalid.txt', Buffer.from('Unsupported picture fixture')],
    'Oversized profile file': ['oversized.png', Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)])],
    "B cannot replace A's picture by ID": ['profile.png', png],
    'Upload small asset': ['asset.bin', Buffer.from('Assignment 3 disposable asset fixture.\n')],
    'Upload multipart asset': ['multipart.bin', Buffer.alloc(6 * 1024 * 1024, 0x61)],
  };
  for (const folder of runtime.item[0].item) for (const item of folder.item) {
    if (/^0[34]/.test(folder.name)) item.request.header.push({ key: 'X-Assignment3-Test-Storage', value: 'isolated' });
    if (item.request.body?.mode !== 'formdata') continue;
    const [filename, bytes] = files[item.name];
    await writeFile(join(fixtureDir, filename), bytes);
    item.request.body.formdata[0].src = filename;
  }

  mongo = await MongoMemoryServer.create({ instance: { dbName } });
  const uri = mongo.getUri(dbName);
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: uri, JWT_SECRET: randomBytes(48).toString('hex'), S3_UPLOADS_ENABLED: 'false',
  });
  const { createApp } = await import('../dist/app.js');
  const { AppError } = await import('../dist/errors/app-error.js');
  const { User } = await import('../dist/models/index.js');
  await mongoose.connect(uri);
  await User.init();

  const stored = new Map();
  const storage = {
    async upload(key, path, contentType) {
      stored.set(key, { bytes: await readFile(path), contentType });
    },
    async get(key) {
      const object = stored.get(key);
      if (!object) throw new AppError(404, 'Object not found');
      return { stream: Readable.from(object.bytes), contentType: object.contentType, length: object.bytes.length };
    },
    async remove(key) {
      if (!stored.delete(key)) throw new AppError(404, 'Object not found');
    },
    async list(prefix) {
      return { keys: [...stored.keys()].filter(key => key.startsWith(prefix)), cursor: null };
    },
  };
  const mailer = { async sendCredential() {} };
  const enabled = createApp(mailer, storage);
  const disabled = createApp(mailer);
  server = createServer((req, res) => {
    const app = req.headers['x-assignment3-test-storage'] === 'isolated' ? enabled : disabled;
    app(req, res);
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  const variables = [{ key: 'baseUrl', value: url }];
  const password = randomBytes(24).toString('hex');
  const passwordHash = await bcrypt.hash(password, 10);
  for (const suffix of ['A', 'B', 'C']) {
    const username = `fixture_${suffix.toLowerCase()}`;
    const email = `${username}@assignment3.test`;
    await User.create({ username, email, passwordHash, verified: true });
    variables.push({ key: `email${suffix}`, value: email }, { key: `password${suffix}`, value: password });
  }
  for (const folder of collection.item[0].item) for (const item of folder.item) {
    if (expected.has(item.name)) throw new Error(`Duplicate request name: ${item.name}`);
    expected.set(item.name, { item, storage: /^0[34]/.test(folder.name) });
  }
  const responses = new Map();
  const stats = await new Promise((resolve, reject) => {
    newman.run({ collection: runtime, environment: { values: variables }, workingDir: fixtureDir }, (error, summary) => {
      if (error) return reject(error);
      if (summary.run.failures.length) {
        return reject(new Error(summary.run.failures.map(failure => `${failure.source?.name}: ${failure.error.message}`).join('\n')));
      }
      resolve(summary.run.stats);
    }).on('request', (error, args) => {
      if (!error && args.response) responses.set(args.item.name, args.response);
    });
  });

  if (responses.size !== expected.size || stats.requests.total !== expected.size) {
    throw new Error(`Captured ${responses.size} of ${expected.size} requests`);
  }
  for (const [name, { item, storage: usedTestStorage }] of expected) {
    const response = responses.get(name);
    if (!response) throw new Error(`Missing response for ${name}`);
    const headers = response.headers.toJSON().filter(header =>
      !['set-cookie', 'authorization', 'proxy-authorization'].includes(header.key.toLowerCase()));
    const json = response.headers.get('content-type')?.includes('application/json');
    let body = response.text();
    if (json) {
      body = JSON.stringify(response.json(), (key, value) =>
        /^(accessToken|refreshToken|password|passwordHash|credential|tokenHash)$/i.test(key) ? '<redacted>' : value, 2);
    }
    const status = STATUS_CODES[response.code];
    item.response = [{
      name: `${response.code} ${status} · ${usedTestStorage ? 'Isolated test storage' : 'Captured response'}`,
      originalRequest: structuredClone(item.request),
      status, code: response.code,
      _postman_previewlanguage: json ? 'json' : 'text',
      header: headers.filter(header => header.key.toLowerCase() !== 'content-length'),
      cookie: [], body,
    }];
  }
  collection.info.name = 'Assignment 3 Social App (Saved Responses)';
  collection.info.description += '\n\nAll response examples were captured from an isolated Newman run against the Social App and disposable MongoDB data. Folders 03 and 04 used the app’s test storage adapter. Login tokens were redacted.';
  await writeFile(outputFile, JSON.stringify(collection, null, 2) + '\n', 'utf8');
  console.log(`${stats.requests.total} requests, ${stats.assertions.total} passing assertions, ${responses.size} saved response examples.`);
} finally {
  if (server) {
    const closed = once(server, 'close');
    server.close();
    await closed;
  }
  await mongoose.disconnect();
  await mongo?.stop();
  await rm(fixtureDir, { recursive: true, force: true, maxRetries: 3 });
}
