import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { Readable } from 'node:stream';
import { readFile } from 'node:fs/promises';
import { S3Client } from '@aws-sdk/client-s3';
import { courseEntries } from '../course-examples/mongoose.js';
import { Follow, FollowStatus, User, Visibility } from '../src/models/index.js';
import { Post } from '../src/models/post.js';
import { Comment } from '../src/models/comment.js';
import { Notification } from '../src/models/notification.js';
import { AppError } from '../src/errors/app-error.js';
import type { ObjectStorage } from '../src/modules/uploads/storage.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'assignment-3-test-secret-at-least-32-characters';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/social_app_course_test';
process.env.S3_UPLOADS_ENABLED = 'false';
const { createApp } = await import('../src/app.js');
const { AuthService } = await import('../src/modules/auth/service.js');
const { s3Storage } = await import('../src/modules/uploads/storage.js');
const mailer = { async sendCredential() {} };
const assets = new Map<string, { bytes: Buffer; type: string }>();
const storage: ObjectStorage = {
  async upload(key, path, type) {
    if (!key || forceFailure) throw new AppError(502, 'Object storage request failed');
    assets.set(key, { bytes: await readFile(path), type });
  },
  async get(key) {
    const object = assets.get(key);
    if (!object) throw new AppError(404, 'Object not found');
    return { stream: Readable.from(object.bytes), contentType: object.type, length: object.bytes.length };
  },
  async remove(key) {
    if (!assets.delete(key)) throw new AppError(404, 'Object not found');
  },
  async list(prefix) { return { keys: [...assets.keys()].filter(key => key.startsWith(prefix)), cursor: null }; },
};
let forceFailure = false;
const api = request(createApp(mailer, storage));
const session = new AuthService(mailer);
const owners: { id: string; bearer: string }[] = [];
const auth = (i: number) => owners[i]!.bearer;
const id = (i: number) => owners[i]!.id;
const dbName = `social_app_course_test_assignment3_${new Types.ObjectId()}`;
let mongo: MongoMemoryServer | undefined;
let connected = false;

beforeAll(async () => {
  const uri = process.env.TEST_MONGODB_URI;
  if (uri && new URL(uri).pathname !== '/social_app_course_test') throw new Error('Use only social_app_course_test');
  if (!uri) mongo = await MongoMemoryServer.create({ instance: { dbName } });
  await mongoose.connect(uri ?? mongo!.getUri(dbName), { dbName });
  connected = true;
  await Notification.init();
  for (const username of ['viewer', 'public', 'pending', 'accepted']) {
    const user = await User.create({
      username, email: `${username}@assignment3.test`, verified: true,
      visibility: username === 'public' ? Visibility.PUBLIC : Visibility.PRIVATE,
    });
    owners.push({ id: user.id, bearer: `Bearer ${(await session.createSession(user.id)).accessToken}` });
  }
}, 180000);

afterAll(async () => {
  try {
    if (connected && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
    await mongo?.stop();
  }
});

it('initializes notification indexes and persists the seven fields with defaults and unique UUIDs', async () => {
  expect(await Notification.countDocuments()).toBe(0);
  const post = await Post.create({ author: id(0), content: 'Notification fixture' });
  const comment = await Comment.create({ author: id(1), post: post.id, content: 'Fixture comment' });
  const fields = { recipient_id: id(0), sender_id: id(1), target_id: comment.id, type: 'new_comment' } as const;
  const before = Date.now();
  const created = await Notification.create(fields);
  const persisted = await Notification.findById(created.id).orFail();
  expect(persisted.toJSON()).toMatchObject({
    recipient_id: new Types.ObjectId(id(0)), sender_id: new Types.ObjectId(id(1)), target_id: comment._id,
    type: 'new_comment', is_read: false, notification_id: expect.stringMatching(/^[\da-f-]{36}$/), created_at: expect.any(Date),
  });
  expect(persisted.created_at.getTime()).toBeGreaterThanOrEqual(before);
  expect(persisted.created_at.getTime()).toBeLessThanOrEqual(Date.now());
  expect((await Notification.create(fields)).notification_id).not.toBe(created.notification_id);
  await expect(Notification.create({ ...fields, notification_id: created.notification_id })).rejects.toMatchObject({ code: 11000 });
  expect(await Notification.collection.indexes()).toEqual(expect.arrayContaining([
    expect.objectContaining({ key: { notification_id: 1 }, unique: true }),
    expect.objectContaining({ key: { recipient_id: 1, created_at: -1 } }),
  ]));
  expect(await Post.findById(post.id).lean()).toMatchObject(post.toObject());
  expect(await Comment.findById(comment.id).lean()).toMatchObject(comment.toObject());
  expect(await User.countDocuments()).toBe(4);
});

it('rejects missing or invalid notification fields', async () => {
  await expect(new Notification().validate()).rejects.toMatchObject({
    errors: { recipient_id: expect.any(Error), sender_id: expect.any(Error), target_id: expect.any(Error), type: expect.any(Error) },
  });
  await expect(new Notification({
    notification_id: 'bad', recipient_id: 'bad', sender_id: 'bad', target_id: 'bad',
    type: 'unknown', is_read: null, created_at: 'invalid',
  }).validate()).rejects.toMatchObject({
    errors: Object.fromEntries(['notification_id', 'recipient_id', 'sender_id', 'target_id', 'type', 'is_read', 'created_at']
      .map(field => [field, expect.any(Error)])),
  });
});

it('paginates newest visible posts and excludes pending, non-followed and deleting posts', async () => {
  const [own, publicPost, pending, accepted] = await Promise.all(owners.map(async (user, i) =>
    Post.create({ author: user.id, content: 'Feed fixture', createdAt: new Date(2027, 0, 1, 0, 0, i) })));
  await Post.create({ author: id(1), content: 'Deleting fixture', deleting: true });
  expect((await api.get('/api/feed')).status).toBe(401);
  expect((await api.get('/api/feed?limit=51').set('Authorization', auth(0))).status).toBe(400);
  const get = (query = '') => api.get(`/api/feed${query}`).set('Authorization', auth(0));
  const before = (await get()).body.data.items.map((post: { _id: string }) => post._id);
  expect(before).not.toContain(pending!.id);
  expect(before).not.toContain(accepted!.id);
  await Follow.create({ follower: id(0), following: id(2), status: FollowStatus.PENDING });
  await Follow.create({ follower: id(0), following: id(3), status: FollowStatus.ACCEPTED });
  expect((await get('?limit=2')).body.data).toMatchObject({
    page: 1, limit: 2, hasMore: true, items: [{ _id: accepted!.id }, { _id: publicPost!.id }],
  });
  const next = await get('?limit=2&page=2');
  expect(next.body.data.items[0]._id).toBe(own!.id);
  expect(JSON.stringify(next.body.data)).not.toMatch(/Deleting fixture|passwordHash|email|profile/);
});

it('demonstrates isolated document, query and model hooks', async () => {
  const events: string[] = [];
  const { Entry, create, softDelete } = courseEntries(events);
  // Assignment 3 - Questions 30–32: Modification, projection and newness
  const draft = new Entry({ details: { title: 'draft' } });
  expect(draft.isNew).toBe(true);
  await draft.save();
  expect(draft.isNew).toBe(false);
  expect(events).toEqual(['pre:validate', 'post:validate', 'pre:save:true', 'post:save:false']);
  draft.set('details.title', 'edited');
  expect(draft.isModified('details')).toBe(true);
  expect(draft.isDirectModified('details')).toBe(false);
  const projected = await Entry.findById(draft.id).select('details.title').orFail();
  expect(projected.isSelected('details')).toBe(true);
  expect(projected.isDirectSelected('details')).toBe(false);
  await create({ details: { title: 'second' } });
  await softDelete(draft.id);
  expect(await Entry.findById(draft.id)).toBeNull();
  expect(await Entry.countDocuments()).toBe(1);
  expect((await Entry.find()).length).toBe(1);
  expect((await Entry.updateOne({ _id: draft.id }, { $set: { 'details.title': 'hidden' } })).matchedCount).toBe(0);
  events.length = 0;
  await expect(Entry.insertMany([{ details: {} }])).rejects.toThrow();
  await Entry.insertMany([{ details: { title: 'bulk' } }]);
  expect(events).toContain('model:insertMany');
  expect(events.some(event => event.startsWith('pre:save'))).toBe(false);
  await Entry.deleteOne({ _id: draft.id });
  expect(events).toContain('query:deleteOne');
  expect(await Entry.collection.findOne({ _id: draft._id })).toBeNull();
});

it('validates pictures, enforces upload identity and controls private picture access', async () => {
  const path = '/api/users/me/profile-picture';
  const put = () => api.put(path).set('Authorization', auth(0));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=', 'base64');
  expect((await api.put(path)).status).toBe(401);
  expect((await put()).status).toBe(400);
  expect((await put().attach('file', Buffer.from('bad'), 'x.txt')).status).toBe(415);
  expect((await put().attach('file', Buffer.from('bad'), 'x.png')).status).toBe(415);
  expect((await put().attach('file', Buffer.alloc(2 * 1024 * 1024 + 1), 'x.png')).status).toBe(413);
  const picture = `/api/users/${id(0)}/profile-picture`;
  expect((await put().attach('file', png, 'x.png')).body.data.profilePictureUrl).toBe(picture);
  expect((await api.get(picture).set('Authorization', auth(1))).status).toBe(403);
  expect((await api.get(picture).set('Authorization', auth(0))).headers['content-type']).toBe('image/png');
  expect((await api.put(picture).set('Authorization', auth(1)).attach('file', png, 'x.png')).status).toBe(404);
  const disabled = () => request(createApp(mailer)).post('/api/assets').set('Authorization', auth(0));
  expect((await disabled().send({})).status).toBe(400);
  expect((await disabled().attach('file', png, 'x.png')).status).toBe(503);
});

it('uses a scoped list check when S3 masks a missing object as access denied', async () => {
  const client = new S3Client({ region: 'us-east-1' });
  const key = `assignment3/${id(0)}/assets/08c54bb8-3f3b-48e1-8296-79976cfd1891`;
  let exists = false;
  vi.spyOn(client, 'send').mockImplementation(async command => {
    if (command.constructor.name === 'ListObjectsV2Command') {
      expect(command.input).toMatchObject({ Bucket: 'test-bucket', Prefix: key, MaxKeys: 1 });
      return { Contents: exists ? [{ Key: key }] : [] };
    }
    throw Object.assign(new Error('Access denied'), { $metadata: { httpStatusCode: 403 } });
  });
  try {
    const store = s3Storage(client, 'test-bucket');
    await expect(store.get(key)).rejects.toMatchObject({ status: 404 });
    await expect(store.remove(key)).rejects.toMatchObject({ status: 404 });
    exists = true;
    await expect(store.get(key)).rejects.toMatchObject({ status: 502 });
  } finally {
    client.destroy();
  }
});

it('stores bounded files, downloads with a safe name, and lists and deletes only owned assets', async () => {
  const upload = () => api.post('/api/assets').set('Authorization', auth(0)).attach('file', Buffer.alloc(6 * 1024 * 1024), 'large.bin');
  const result = await upload();
  expect(result.status).toBe(201);
  const path = `/api/assets/${result.body.data.id}`;
  expect((await api.get(path).set('Authorization', auth(1))).status).toBe(404);
  expect((await api.delete(path).set('Authorization', auth(1))).status).toBe(404);
  expect((await api.get('/api/assets').set('Authorization', auth(1))).body.data.keys).toEqual([]);
  expect((await api.get('/api/assets').set('Authorization', auth(0))).body.data.keys).toEqual([result.body.data.key]);
  expect((await api.get(`${path}?filename=..%2Fbad`).set('Authorization', auth(0))).status).toBe(400);
  expect((await api.get('/api/assets/not-a-uuid').set('Authorization', auth(0))).status).toBe(400);
  const file = await api.get(`${path}?filename=course.bin`).set('Authorization', auth(0));
  expect(file.headers['content-disposition']).toMatch(/filename="?course\.bin"?$/);
  expect(file.body).toHaveLength(6 * 1024 * 1024);
  expect((await api.delete(path).set('Authorization', auth(0))).status).toBe(204);
  expect((await api.delete(path).set('Authorization', auth(0))).status).toBe(404);
  forceFailure = true;
  try { expect((await upload()).status).toBe(502); } finally { forceFailure = false; }
});

it('uses managed S3 multipart and aborts failed multipart uploads without live AWS', async () => {
  const client = new S3Client({ region: 'us-east-1' });
  const commands: string[] = [];
  let fail = false;
  vi.spyOn(client, 'send').mockImplementation(async command => {
    const name = command.constructor.name;
    commands.push(name);
    if (name === 'CreateMultipartUploadCommand') return { UploadId: 'test-upload' };
    if (name === 'UploadPartCommand') {
      if (fail) throw new Error('simulated storage failure');
      return { ETag: 'test-etag' };
    }
    return {};
  });
  const sdkApi = request(createApp(mailer, s3Storage(client, 'test-bucket')));
  const upload = () => sdkApi.post('/api/assets').set('Authorization', auth(0)).attach('file', Buffer.alloc(6 * 1024 * 1024), 'large.bin');
  try {
    expect((await upload()).status).toBe(201);
    expect(commands).toEqual(['CreateMultipartUploadCommand', 'UploadPartCommand', 'UploadPartCommand', 'CompleteMultipartUploadCommand']);
    commands.length = 0;
    fail = true;
    expect((await upload()).status).toBe(502);
    expect(commands).toContain('AbortMultipartUploadCommand');
    expect(commands).not.toContain('CompleteMultipartUploadCommand');
  } finally {
    client.destroy();
  }
});
