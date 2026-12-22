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
let sampleProduct;
let lowStockProduct;

before(async () => {
  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_auth_test';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_stage2_unit_tests_32chars';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  await seedProducts();

  sampleProduct = await Product.findOne({ slug: 'anker-100w-gan-ii-charger' });
  lowStockProduct = await Product.findOne({ slug: 'zenbook-14-oled-ultra-5' });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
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

test('POST /api/auth/register creates customer, hashes password, ignores role escalation', async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Buyer',
      email: 'buyer@example.com',
      password: 'strongpassword123',
      role: 'admin',
    }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.ok(body.token);
  assert.equal(body.user.email, 'buyer@example.com');
  assert.equal(body.user.role, 'customer');
  assert.equal(body.user.passwordHash, undefined);
});

test('POST /api/auth/register rejects duplicate email', async () => {
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Buyer Again',
      email: 'buyer@example.com',
      password: 'strongpassword123',
    }),
  });
  assert.equal(res.status, 409);
});

test('POST /api/auth/login rejects wrong password and succeeds with valid password', async () => {
  const bad = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', password: 'wrongpassword' }),
  });
  assert.equal(bad.status, 401);

  const ok = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', password: 'strongpassword123' }),
  });
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.ok(body.token);
  token = body.token;
});

test('GET /api/cart requires authentication', async () => {
  const res = await fetch(`${baseUrl}/api/cart`);
  assert.equal(res.status, 401);
});

test('PUT /api/cart saves items and ignores tampered client prices', async () => {
  const res = await fetch(`${baseUrl}/api/cart`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items: [{ productId: String(sampleProduct._id), quantity: 2, unitPrice: 1, price: 1 }],
      subtotal: 2,
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.itemCount, 2);
  assert.equal(body.subtotal, sampleProduct.price * 2);
  assert.equal(body.items[0].unitPrice, sampleProduct.price);
});

test('PUT /api/cart rejects quantity above stock and invalid quantities', async () => {
  const overStock = await fetch(`${baseUrl}/api/cart`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items: [{ productId: String(lowStockProduct._id), quantity: lowStockProduct.stock + 5 }],
    }),
  });
  assert.equal(overStock.status, 400);

  const badQty = await fetch(`${baseUrl}/api/cart`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      items: [{ productId: String(sampleProduct._id), quantity: 1.5 }],
    }),
  });
  assert.equal(badQty.status, 400);
});

test('Cart persists after logging out and logging in again', async () => {
  await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });

  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', password: 'strongpassword123' }),
  });
  assert.equal(loginRes.status, 200);
  const { token: freshToken } = await loginRes.json();

  const cartRes = await fetch(`${baseUrl}/api/cart`, {
    headers: { Authorization: `Bearer ${freshToken}` },
  });
  assert.equal(cartRes.status, 200);
  const cart = await cartRes.json();
  assert.equal(cart.itemCount, 2);
  assert.equal(cart.subtotal, sampleProduct.price * 2);
  assert.equal(cart.items[0].productId, String(sampleProduct._id));
});
