import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { getRazorpayConfig } from '../config/env.js';

export function createRazorpayOrderOnGateway({ amountInPaise, receipt }) {
  const { keyId, keySecret } = getRazorpayConfig();
  if (!keyId || !keySecret) {
    throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in server/.env.');
  }

  const client = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  return client.orders.create({
    amount: amountInPaise,
    currency: 'INR',
    receipt,
    notes: {
      store: 'KILO Electronics (test mode)',
    },
  });
}

export function computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, keySecret) {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature({ razorpayOrderId, razorpayPaymentId, signature }) {
  const { keySecret } = getRazorpayConfig();
  if (!keySecret || !razorpayOrderId || !razorpayPaymentId || !signature) {
    return false;
  }

  const expected = computeRazorpaySignature(razorpayOrderId, razorpayPaymentId, keySecret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(String(signature), 'utf8');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
