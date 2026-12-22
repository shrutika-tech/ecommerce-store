import { Router } from 'express';
import { Wishlist } from '../models/Wishlist.js';
import { Product } from '../models/Product.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { isValidObjectId } from '../utils/validate.js';

const router = Router();

router.use(requireAuth);

async function buildWishlistResponse(userId) {
  const wishlist = await Wishlist.findOne({ userId });
  if (!wishlist || wishlist.productIds.length === 0) {
    return { productIds: [], products: [] };
  }

  const products = await Product.find({ _id: { $in: wishlist.productIds } });
  const map = new Map(products.map((p) => [String(p._id), p]));
  const ordered = wishlist.productIds
    .map((id) => map.get(String(id)))
    .filter(Boolean);

  if (ordered.length !== wishlist.productIds.length) {
    wishlist.productIds = ordered.map((p) => p._id);
    await wishlist.save();
  }

  return {
    productIds: ordered.map((p) => String(p._id)),
    products: ordered,
  };
}

// GET /api/wishlist
router.get('/', async (req, res, next) => {
  try {
    const data = await buildWishlistResponse(req.user._id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// PUT /api/wishlist — replaces the user's saved productIds list
router.put('/', async (req, res, next) => {
  try {
    const rawIds = req.body?.productIds;
    if (!Array.isArray(rawIds)) {
      throw new AppError(400, 'Request body must include a productIds array.');
    }
    if (rawIds.length > 100) {
      throw new AppError(400, 'Wishlist cannot hold more than 100 products.');
    }

    const uniqueIds = [];
    for (const raw of rawIds) {
      const id = String(raw || '').trim();
      if (!isValidObjectId(id)) {
        throw new AppError(400, `Invalid product ID: "${id}".`);
      }
      if (!uniqueIds.includes(id)) {
        uniqueIds.push(id);
      }
    }

    if (uniqueIds.length > 0) {
      const count = await Product.countDocuments({ _id: { $in: uniqueIds } });
      if (count !== uniqueIds.length) {
        throw new AppError(404, 'One or more products do not exist.');
      }
    }

    await Wishlist.findOneAndUpdate(
      { userId: req.user._id },
      { $set: { productIds: uniqueIds } },
      { upsert: true, new: true, runValidators: true }
    );

    const data = await buildWishlistResponse(req.user._id);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
