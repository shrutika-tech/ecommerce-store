import { Router } from 'express';
import { Cart } from '../models/Cart.js';
import { Order } from '../models/Order.js';
import { Product } from '../models/Product.js';
import { getRazorpayConfig, isRazorpayConfigured } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidObjectId } from '../utils/validate.js';
import {
  createRazorpayOrderOnGateway,
  verifyRazorpaySignature,
} from '../utils/razorpay.js';

const router = Router();

function validateAddress(raw) {
  const fullName = String(raw?.fullName || '').trim();
  const phone = String(raw?.phone || '').trim();
  const street = String(raw?.street || '').trim();
  const city = String(raw?.city || '').trim();
  const state = String(raw?.state || '').trim();
  const pinCode = String(raw?.pinCode || '').trim();

  const errors = [];
  if (fullName.length < 2) errors.push('Full name is required.');
  if (!/^[+\d\s-]{8,18}$/.test(phone)) errors.push('Enter a valid phone number.');
  if (street.length < 5) errors.push('Street address must be at least 5 characters.');
  if (city.length < 2) errors.push('City is required.');
  if (state.length < 2) errors.push('State is required.');
  if (!/^[A-Za-z0-9\s-]{4,10}$/.test(pinCode)) errors.push('Enter a valid PIN/postal code.');

  if (errors.length > 0) {
    throw new AppError(400, errors[0], errors);
  }

  return { fullName, phone, street, city, state, pinCode };
}

// GET /api/orders/config (never exposes keySecret)
router.get('/config', (_req, res) => {
  const { keyId } = getRazorpayConfig();
  res.json({
    razorpayConfigured: isRazorpayConfigured(),
    keyId: isRazorpayConfigured() ? keyId : '',
    currency: 'INR',
    mode: 'test',
  });
});

router.use(requireAuth);

// GET /api/orders — authenticated user's order history
router.get('/', async (req, res, next) => {
  try {
    const orders = await Order.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError(400, 'Invalid order ID.');
    }
    const order = await Order.findById(id);
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    if (String(order.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      throw new AppError(403, 'You do not have access to this order.');
    }
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders — creates a pending order using server-calculated cart prices + Razorpay order
router.post('/', async (req, res, next) => {
  try {
    const address = validateAddress(req.body?.address);

    if (!isRazorpayConfigured()) {
      throw new AppError(
        503,
        'Razorpay test keys are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to server/.env and restart the backend.'
      );
    }

    const cart = await Cart.findOne({ userId: req.user._id });
    if (!cart || cart.items.length === 0) {
      throw new AppError(400, 'Your cart is empty. Add products before checking out.');
    }

    const ids = cart.items.map((i) => i.productId);
    const products = await Product.find({ _id: { $in: ids } });
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    const orderItems = [];
    let total = 0;

    for (const entry of cart.items) {
      const product = productMap.get(String(entry.productId));
      if (!product) {
        throw new AppError(400, 'A product in your cart is no longer available.');
      }
      if (product.stock < entry.quantity) {
        throw new AppError(
          400,
          `Insufficient stock for "${product.name}". Only ${product.stock} available.`
        );
      }

      // Strictly use DB price; ignore any client-supplied prices or totals
      total += product.price * entry.quantity;
      orderItems.push({
        productId: product._id,
        name: product.name,
        imageUrl: product.imageUrl,
        price: product.price,
        quantity: entry.quantity,
      });
    }

    const amountInPaise = Math.round(total * 100);
    const receipt = `kilo_${Date.now()}_${String(req.user._id).slice(-6)}`;

    const orderCreator = req.app.locals.createRazorpayOrder || createRazorpayOrderOnGateway;
    let rpOrder;
    try {
      rpOrder = await orderCreator({ amountInPaise, receipt });
    } catch (err) {
      throw new AppError(
        502,
        err?.error?.description || err?.message || 'Could not create Razorpay test order.'
      );
    }

    const order = await Order.create({
      userId: req.user._id,
      items: orderItems,
      total,
      address,
      status: 'pending',
      razorpayOrderId: rpOrder.id,
    });

    const { keyId } = getRazorpayConfig();
    res.status(201).json({
      order,
      razorpay: {
        orderId: rpOrder.id,
        amount: rpOrder.amount,
        currency: rpOrder.currency || 'INR',
        keyId,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders/verify — marks order paid ONLY after valid HMAC-SHA256 signature verification
router.post('/verify', async (req, res, next) => {
  try {
    const orderId = String(req.body?.orderId || '').trim();
    const razorpayOrderId = String(req.body?.razorpay_order_id || '').trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id || '').trim();
    const razorpaySignature = String(req.body?.razorpay_signature || '').trim();

    if (!isValidObjectId(orderId)) {
      throw new AppError(400, 'Invalid order ID.');
    }
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      throw new AppError(400, 'Payment verification fields are missing.');
    }

    const order = await Order.findById(orderId);
    if (!order) {
      throw new AppError(404, 'Order not found.');
    }
    if (String(order.userId) !== String(req.user._id)) {
      throw new AppError(403, 'You do not have permission to verify this order.');
    }
    if (order.status === 'paid') {
      return res.json({ order, verified: true });
    }
    if (order.razorpayOrderId !== razorpayOrderId) {
      throw new AppError(400, 'Razorpay order ID does not match this order.');
    }

    const isValid = verifyRazorpaySignature({
      razorpayOrderId,
      razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValid) {
      throw new AppError(
        400,
        'Payment signature verification failed. Order remains pending.'
      );
    }

    // Atomically decrement stock where still available
    for (const item of order.items) {
      await Product.updateOne(
        { _id: item.productId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      );
    }

    order.status = 'paid';
    order.paymentId = razorpayPaymentId;
    order.paidAt = new Date();
    await order.save();

    // Clear the authenticated user's cart only after payment is verified
    await Cart.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { items: [] } }
    );

    res.json({ order, verified: true });
  } catch (err) {
    next(err);
  }
});

export default router;
