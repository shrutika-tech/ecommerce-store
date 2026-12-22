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
let app;
let laptop;

before(async () => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.QDRANT_URL;
  delete process.env.QDRANT_API_KEY;

  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_assistant_test';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  await seedProducts();
  laptop = await Product.findOne({ slug: 'swift-go-14-oled-ryzen-5' });

  app = createApp();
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

test('GET /api/assistant/config returns catalog-filter when RAG keys are absent', async () => {
  const res = await fetch(`${baseUrl}/api/assistant/config`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ragConfigured, false);
  assert.equal(body.mode, 'catalog-filter');
});

test('POST /api/assistant validates empty/short messages', async () => {
  const res = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'a' }),
  });
  assert.equal(res.status, 400);
});

test('POST /api/assistant recommends real products within stated budget', async () => {
  const res = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'lightweight laptop for coding under 70000' }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.mode, 'catalog-filter');
  assert.equal(body.detectedMaxPrice, 70000);
  assert.ok(body.products.length > 0);
  assert.ok(body.products.every((p) => p.price <= 70000));
});

test('POST /api/assistant says clearly when nothing matches', async () => {
  const res = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'projector 8k under 10000' }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.products.length, 0);
  assert.match(body.answer, /nothing/i);
});

test('RAG pipeline filters out hallucinated product IDs not in MongoDB', async () => {
  const realId = String(laptop._id);
  app.locals.assistantDeps = {
    embeddings: { embedQuery: async () => [0.1, 0.2, 0.3] },
    qdrant: {
      search: async () => [{ payload: { productId: realId } }],
    },
    llm: {
      invoke: async () => ({
        content: JSON.stringify({
          answer: 'Consider Swift Go 14 OLED for coding within your budget.',
          recommendedIds: [realId, 'hallucinated_fake_product_id'],
        }),
      }),
    },
  };

  try {
    const res = await fetch(`${baseUrl}/api/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'coding laptop under 60000' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.mode, 'rag');
    assert.equal(body.products.length, 1);
    assert.equal(body.products[0]._id, realId);
  } finally {
    delete app.locals.assistantDeps;
  }
});
