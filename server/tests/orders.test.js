import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedProducts } from '../src/seed/seed.js';
import { Product } from '../src/models/Product.js';
import { computeRazorpaySignature } from '../src/utils/razorpay.js';

const TEST_SECRET = 'rzp_test_secret_for_automated_tests_only';
const TEST_KEY_ID = 'rzp_test_keyid_unit_test';

let server;
let baseUrl;
let tokenA;
let tokenB;
let product;
let initialStock;
let createdOrder;
let fakeRpOrderId;

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_stage3_unit_tests_32chars';
  process.env.RAZORPAY_KEY_ID = TEST_KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = TEST_SECRET;

  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_orders_test';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  await seedProducts();

  product = await Product.findOne({ slug: 'anker-100w-gan-ii-charger' });
  initialStock = product.stock;

  const app = createApp();
  // Inject deterministic Razorpay order stub so unit tests run offline while testing real HMAC verification
  app.locals.createRazorpayOrder = async ({ amountInPaise }) => {
    fakeRpOrderId = `order_test_${Date.now()}`;
    return { id: fakeRpOrderId, amount: amountInPaise, currency: 'INR' };
  };

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const regA = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Buyer A', email: 'a@example.com', password: 'password123' }),
  });
  tokenA = (await regA.json()).token;

  const regB = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Buyer B', email: 'b@example.com', password: 'password123' }),
  });
  tokenB = (await regB.json()).token;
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

const validAddress = {
  fullName: 'Aarav Mehta',
  phone: '+91 98200 00000',
  street: '14 MG Road, Camp',
  city: 'Pune',
  state: 'Maharashtra',
  pinCode: '411001',
};

test('GET /api/orders/config exposes public keyId only, never keySecret', async () => {
  const res = await fetch(`${baseUrl}/api/orders/config`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.razorpayConfigured, true);
  assert.equal(body.keyId, TEST_KEY_ID);
  assert.equal(body.keySecret, undefined);
});

test('POST /api/orders requires auth and validates empty cart & address', async () => {
  const unauth = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address: validAddress }),
  });
  assert.equal(unauth.status, 401);

  const badAddr = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ address: { fullName: 'A' } }),
  });
  assert.equal(badAddr.status, 400);

  const emptyCart = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ address: validAddress }),
  });
  assert.equal(emptyCart.status, 400);
});

test('POST /api/orders creates pending order with server-calculated total', async () => {
  await fetch(`${baseUrl}/api/cart`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ items: [{ productId: String(product._id), quantity: 2 }] }),
  });

  const res = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({ address: validAddress, total: 1 }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  createdOrder = body.order;

  assert.equal(createdOrder.status, 'pending');
  assert.equal(createdOrder.total, product.price * 2);
  assert.equal(body.razorpay.amount, product.price * 2 * 100);
  assert.equal(body.razorpay.orderId, fakeRpOrderId);
});

test('POST /api/orders/verify rejects bad signature and keeps order pending', async () => {
  const res = await fetch(`${baseUrl}/api/orders/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      orderId: createdOrder._id,
      razorpay_order_id: fakeRpOrderId,
      razorpay_payment_id: 'pay_test_bad',
      razorpay_signature: 'invalid_tampered_signature',
    }),
  });
  assert.equal(res.status, 400);

  const check = await fetch(`${baseUrl}/api/orders/${createdOrder._id}`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  const body = await check.json();
  assert.equal(body.order.status, 'pending');

  const cartCheck = await fetch(`${baseUrl}/api/cart`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal((await cartCheck.json()).itemCount, 2);
});

test('POST /api/orders/verify marks order paid with valid HMAC signature, decrements stock, clears cart', async () => {
  const paymentId = 'pay_test_valid_001';
  const validSig = computeRazorpaySignature(fakeRpOrderId, paymentId, TEST_SECRET);

  const res = await fetch(`${baseUrl}/api/orders/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify({
      orderId: createdOrder._id,
      razorpay_order_id: fakeRpOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: validSig,
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.verified, true);
  assert.equal(body.order.status, 'paid');
  assert.equal(body.order.paymentId, paymentId);

  const updatedProduct = await Product.findById(product._id);
  assert.equal(updatedProduct.stock, initialStock - 2);

  const cartCheck = await fetch(`${baseUrl}/api/cart`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  assert.equal((await cartCheck.json()).itemCount, 0);
});

test('GET /api/orders isolates orders per user and preserves purchase price', async () => {
  // Change product price after purchase to confirm order snapshot stays untouched
  await Product.updateOne({ _id: product._id }, { $set: { price: product.price + 500 } });

  const histA = await fetch(`${baseUrl}/api/orders`, {
    headers: { Authorization: `Bearer ${tokenA}` },
  });
  const bodyA = await histA.json();
  assert.equal(bodyA.orders.length, 1);
  assert.equal(bodyA.orders[0].items[0].price, product.price);

  const crossUser = await fetch(`${baseUrl}/api/orders/${createdOrder._id}`, {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  assert.equal(crossUser.status, 403);
});
