import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedProducts } from '../src/seed/seed.js';

let server;
let baseUrl;
let sampleProductId;

before(async () => {
  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_test';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  const seedStats = await seedProducts();
  assert.equal(seedStats.total, 24, 'Expected 24 seeded products');

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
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

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
});

test('GET /api/products returns paginated products and category facets', async () => {
  const res = await fetch(`${baseUrl}/api/products?page=1&limit=8`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.items.length, 8);
  assert.equal(body.pagination.total, 24);
  assert.equal(body.pagination.totalPages, 3);
  assert.equal(body.catalogTotal, 24);
  assert.ok(Array.isArray(body.categories));
  sampleProductId = body.items[0]._id;
});

test('GET /api/products supports category filter', async () => {
  const res = await fetch(`${baseUrl}/api/products?category=Laptops&limit=20`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.items.length, 6);
  assert.ok(body.items.every((p) => p.category === 'Laptops'));
});

test('GET /api/products supports natural search with detected budget', async () => {
  const res = await fetch(
    `${baseUrl}/api/products?q=${encodeURIComponent('lightweight laptop for coding under 70000')}`
  );
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.appliedQuery.detectedMaxPrice, 70000);
  assert.ok(body.items.length > 0, 'Expected matching laptops under 70000');
  assert.ok(body.items.every((p) => p.price <= 70000));
});

test('GET /api/products validates bad price params', async () => {
  const res = await fetch(`${baseUrl}/api/products?minPrice=-5`);
  assert.equal(res.status, 400);
});

test('GET /api/products validates minPrice > maxPrice', async () => {
  const res = await fetch(`${baseUrl}/api/products?minPrice=50000&maxPrice=10000`);
  assert.equal(res.status, 400);
});

test('GET /api/products/:id returns single product with plain specs object', async () => {
  const res = await fetch(`${baseUrl}/api/products/${sampleProductId}`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.product._id, sampleProductId);
  assert.equal(typeof body.product.specs, 'object');
  assert.ok(Object.keys(body.product.specs).length > 0);
});

test('GET /api/products/:id returns 404 for unknown slug/id', async () => {
  const res = await fetch(`${baseUrl}/api/products/non-existent-product-slug`);
  assert.equal(res.status, 404);
});
