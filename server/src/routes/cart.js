import { Router } from 'express';
import { Cart } from '../models/Cart.js';
import { Product } from '../models/Product.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidObjectId } from '../utils/validate.js';
import { buildCartResponse } from '../utils/cartHelpers.js';

const router = Router();
const MAX_QTY_PER_ITEM = 20;

// All cart routes require a logged-in user
router.use(requireAuth);

// GET /api/cart
router.get('/', async (req, res, next) => {
  try {
    const cart = await buildCartResponse(req.user._id);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

// PUT /api/cart — replaces the authenticated user's cart after validating stock & IDs on the server.
// Any client-sent price/total fields are ignored.
router.put('/', async (req, res, next) => {
  try {
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems)) {
      throw new AppError(400, 'Request body must include an items array.');
    }
    if (rawItems.length > 50) {
      throw new AppError(400, 'Cart cannot contain more than 50 distinct products.');
    }

    // Deduplicate productIds by summing quantities
    const mergedMap = new Map();
    for (const entry of rawItems) {
      const productId = String(entry?.productId || '').trim();
      const quantity = Number(entry?.quantity);

      if (!isValidObjectId(productId)) {
        throw new AppError(400, `Invalid product ID: "${productId}".`);
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QTY_PER_ITEM) {
        throw new AppError(
          400,
          `Quantity must be a whole number between 1 and ${MAX_QTY_PER_ITEM}.`
        );
      }

      const nextQty = (mergedMap.get(productId) || 0) + quantity;
      if (nextQty > MAX_QTY_PER_ITEM) {
        throw new AppError(
          400,
          `Maximum quantity per product is ${MAX_QTY_PER_ITEM}.`
        );
      }
      mergedMap.set(productId, nextQty);
    }

    const ids = [...mergedMap.keys()];
    if (ids.length > 0) {
      const products = await Product.find({ _id: { $in: ids } });
      if (products.length !== ids.length) {
        throw new AppError(404, 'One or more products in your cart no longer exist.');
      }

      for (const product of products) {
        const qty = mergedMap.get(String(product._id));
        if (product.stock < 1) {
          throw new AppError(400, `"${product.name}" is currently out of stock.`);
        }
        if (qty > product.stock) {
          throw new AppError(
            400,
            `Only ${product.stock} unit(s) of "${product.name}" are available.`
          );
        }
      }
    }

    const normalizedItems = ids.map((productId) => ({
      productId,
      quantity: mergedMap.get(productId),
    }));

    await Cart.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { items: normalizedItems } },
      { upsert: true, new: true, runValidators: true }
    );

    const cart = await buildCartResponse(req.user._id);
    res.json(cart);
  } catch (err) {
    next(err);
  }
});

export default router;
