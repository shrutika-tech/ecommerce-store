import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Order } from '../src/models/Order.js';
import { Product } from '../src/models/Product.js';
import { seedProducts } from '../src/seed/seed.js';

let server;
let baseUrl;
let customerToken;
let adminToken;
let createdProductId;
let sampleOrder;

before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key_for_stage5_unit_tests_32chars';
  const testUri = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/kilo_store_admin_test';
  await connectDB(testUri);
  await mongoose.connection.dropDatabase();
  await seedProducts();

  const passwordHash = await bcrypt.hash('password123', 10);
  const adminUser = await User.create({
    name: 'Admin User',
    email: 'admin@kilo.test',
    passwordHash,
    role: 'admin',
  });
  const customerUser = await User.create({
    name: 'Regular Customer',
    email: 'customer@kilo.test',
    passwordHash,
    role: 'customer',
  });

  const sampleProduct = await Product.findOne({});
  sampleOrder = await Order.create({
    userId: customerUser._id,
    items: [
      {
        productId: sampleProduct._id,
        name: sampleProduct.name,
        imageUrl: sampleProduct.imageUrl,
        price: sampleProduct.price,
        quantity: 1,
      },
    ],
    total: sampleProduct.price,
    address: {
      fullName: 'Regular Customer',
      phone: '9820000000',
      street: '10 Test Street',
      city: 'Pune',
      state: 'Maharashtra',
      pinCode: '411001',
    },
    status: 'paid',
    paymentId: 'pay_test_admin_001',
  });

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  const loginAdmin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminUser.email, password: 'password123' }),
  });
  adminToken = (await loginAdmin.json()).token;

  const loginCustomer = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: customerUser.email, password: 'password123' }),
  });
  customerToken = (await loginCustomer.json()).token;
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

const newProductPayload = {
  name: 'Keychron Q1 Pro Mechanical',
  brand: 'Keychron',
  category: 'Peripherals',
  price: 16499,
  stock: 6,
  imageUrl: '/images/keyboard-studio.jpg',
  description: 'Full aluminum wireless 75% mechanical keyboard with gasket mount.',
  specs: { Layout: '75%', Connectivity: 'Bluetooth + USB-C' },
  tags: ['keyboard', 'wireless', 'aluminum'],
};

test('Admin routes block unauthenticated (401) and customer (403) callers', async () => {
  assert.equal((await fetch(`${baseUrl}/api/admin/orders`)).status, 401);
  assert.equal(
    (
      await fetch(`${baseUrl}/api/admin/orders`, {
        headers: { Authorization: `Bearer ${customerToken}` },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/products`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${customerToken}`,
        },
        body: JSON.stringify(newProductPayload),
      })
    ).status,
    403
  );
});

test('Admin can create, update, and delete products', async () => {
  const createRes = await fetch(`${baseUrl}/api/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(newProductPayload),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()).product;
  createdProductId = created._id;
  assert.equal(created.name, newProductPayload.name);

  const editRes = await fetch(`${baseUrl}/api/products/${createdProductId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ price: 15999, stock: 9 }),
  });
  assert.equal(editRes.status, 200);
  const edited = (await editRes.json()).product;
  assert.equal(edited.price, 15999);
  assert.equal(edited.stock, 9);

  const delRes = await fetch(`${baseUrl}/api/products/${createdProductId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(delRes.status, 200);

  const gone = await fetch(`${baseUrl}/api/products/${createdProductId}`);
  assert.equal(gone.status, 404);
});

test('Admin can list all orders and update order status with validation', async () => {
  const listRes = await fetch(`${baseUrl}/api/admin/orders`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(listRes.status, 200);
  const { orders } = await listRes.json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].userId.email, 'customer@kilo.test');

  const badStatus = await fetch(`${baseUrl}/api/admin/orders/${sampleOrder._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'flying' }),
  });
  assert.equal(badStatus.status, 400);

  const okStatus = await fetch(`${baseUrl}/api/admin/orders/${sampleOrder._id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ status: 'shipped' }),
  });
  assert.equal(okStatus.status, 200);
  assert.equal((await okStatus.json()).order.status, 'shipped');
});
