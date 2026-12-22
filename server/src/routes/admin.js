import { Router } from 'express';
import { Order, ORDER_STATUSES } from '../models/Order.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidObjectId } from '../utils/validate.js';

const router = Router();

// All admin routes strictly enforce authentication + admin role
router.use(requireAuth, requireAdmin);

// GET /api/admin/orders
router.get('/orders', async (req, res, next) => {
  try {
    const statusFilter = String(req.query?.status || '').trim();
    const filter = {};
    if (statusFilter && statusFilter !== 'all') {
      if (!ORDER_STATUSES.includes(statusFilter)) {
        throw new AppError(400, `Unsupported order status "${statusFilter}".`);
      }
      filter.status = statusFilter;
    }

    const orders = await Order.find(filter)
      .populate('userId', 'name email role')
      .sort({ createdAt: -1 });

    res.json({ orders, statuses: ORDER_STATUSES });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/admin/orders/:id (and support PATCH /api/admin/orders with orderId in body)
async function handleStatusUpdate(req, res, next) {
  try {
    const id = req.params.id || String(req.body?.orderId || '').trim();
    const status = String(req.body?.status || '').trim();

    if (!isValidObjectId(id)) {
      throw new AppError(400, 'Invalid order ID.');
    }
    if (!ORDER_STATUSES.includes(status)) {
      throw new AppError(400, `Status must be one of: ${ORDER_STATUSES.join(', ')}.`);
    }

    const order = await Order.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true, runValidators: true }
    ).populate('userId', 'name email role');

    if (!order) {
      throw new AppError(404, 'Order not found.');
    }

    res.json({ order });
  } catch (err) {
    next(err);
  }
}

router.patch('/orders/:id', handleStatusUpdate);
router.patch('/orders', handleStatusUpdate);

export default router;
