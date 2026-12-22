import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedProducts } from '../src/seed/seed.js';
import { Product } from '../src/models/Product.js';

let server;
let baseUrl;
let token;
let laptop;
let headphones;

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_stage6_unit_tests_32chars';
  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_social_test';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  const stats = await seedProducts();
  assert.ok(stats.sampleReviewsTotal >= 1);

  laptop = await Product.findOne({ slug: 'swift-go-14-oled-ryzen-5' });
  headphones = await Product.findOne({ slug: 'wh-ch720n-wireless-anc-headphones' });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const reg = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Reviewer One', email: 'rev@example.com', password: 'password123' }),
  });
  token = (await reg.json()).token;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});

test('GET /api/products/:id/reviews returns seeded sample reviews flagged isSample', async () => {
  const res = await fetch(`${baseUrl}/api/products/${laptop._id}/reviews`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.count, 1);
  assert.equal(body.reviews[0].isSample, true);
  assert.equal(body.averageRating, 4);
});

test('POST /api/products/:id/reviews requires auth, validates input, saves user review', async () => {
  const unauth = await fetch(`${baseUrl}/api/products/${laptop._id}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating: 5, comment: 'Great build quality.' }),
  });
  assert.equal(unauth.status, 401);

  const badRating = await fetch(`${baseUrl}/api/products/${laptop._id}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rating: 6, comment: 'Out of bounds rating.' }),
  });
  assert.equal(badRating.status, 400);

  const ok = await fetch(`${baseUrl}/api/products/${laptop._id}/reviews`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ rating: 5, comment: 'Sharp screen and quiet keyboard.', isSample: true }),
  });
  assert.equal(ok.status, 201);
  const created = (await ok.json()).review;
  assert.equal(created.isSample, false);
  assert.equal(created.authorName, 'Reviewer One');

  const afterList = await fetch(`${baseUrl}/api/products/${laptop._id}/reviews`);
  const afterBody = await afterList.json();
  assert.equal(afterBody.count, 2);
  assert.equal(afterBody.averageRating, 4.5);
});

test('Wishlist requires auth, saves unique products, and persists', async () => {
  assert.equal((await fetch(`${baseUrl}/api/wishlist`)).status, 401);

  const saveRes = await fetch(`${baseUrl}/api/wishlist`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      productIds: [String(laptop._id), String(headphones._id), String(laptop._id)],
    }),
  });
  assert.equal(saveRes.status, 200);
  const saved = await saveRes.json();
  assert.equal(saved.productIds.length, 2);
  assert.equal(saved.products.length, 2);

  const removeRes = await fetch(`${baseUrl}/api/wishlist`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ productIds: [String(laptop._id)] }),
  });
  assert.equal(removeRes.status, 200);
  assert.equal((await removeRes.json()).productIds.length, 1);
});
