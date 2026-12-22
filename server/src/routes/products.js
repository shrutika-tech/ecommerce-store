import { Router } from 'express';
import { Product } from '../models/Product.js';
import { Review } from '../models/Review.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  escapeRegex,
  isValidObjectId,
  parseNaturalQuery,
  parsePositiveNumber,
} from '../utils/validate.js';

const router = Router();

const ALLOWED_CATEGORIES = ['Laptops', 'Audio', 'Monitors', 'Peripherals', 'Power'];

const SORT_MAP = {
  price_asc: { price: 1, name: 1 },
  price_desc: { price: -1, name: 1 },
  stock_desc: { stock: -1, price: 1 },
  newest: { createdAt: -1 },
  name_asc: { name: 1 },
};

function makeSlug(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

function validateProductPayload(body, { partial = false } = {}) {
  const out = {};

  if (!partial || body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (name.length < 2 || name.length > 140) {
      throw new AppError(400, 'Product name must be between 2 and 140 characters.');
    }
    out.name = name;
  }

  if (body.slug !== undefined || (!partial && out.name)) {
    const slug = makeSlug(body.slug || out.name);
    if (!slug) {
      throw new AppError(400, 'A valid product slug could not be generated.');
    }
    out.slug = slug;
  }

  if (!partial || body.description !== undefined) {
    const description = String(body.description || '').trim();
    if (description.length < 10 || description.length > 2000) {
      throw new AppError(400, 'Description must be between 10 and 2000 characters.');
    }
    out.description = description;
  }

  if (!partial || body.category !== undefined) {
    const category = String(body.category || '').trim();
    if (!ALLOWED_CATEGORIES.includes(category)) {
      throw new AppError(400, `Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}.`);
    }
    out.category = category;
  }

  if (!partial || body.brand !== undefined) {
    const brand = String(body.brand || '').trim();
    if (brand.length < 1 || brand.length > 60) {
      throw new AppError(400, 'Brand is required (max 60 characters).');
    }
    out.brand = brand;
  }

  if (!partial || body.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0) {
      throw new AppError(400, 'Price must be a non-negative number.');
    }
    out.price = Math.round(price);
  }

  if (!partial || body.stock !== undefined) {
    const stock = Number(body.stock);
    if (!Number.isInteger(stock) || stock < 0) {
      throw new AppError(400, 'Stock must be a non-negative whole number.');
    }
    out.stock = stock;
  }

  if (!partial || body.imageUrl !== undefined) {
    const imageUrl = String(body.imageUrl || '').trim();
    if (!imageUrl || (!imageUrl.startsWith('/') && !/^https?:\/\//i.test(imageUrl))) {
      throw new AppError(400, 'imageUrl must start with / or http(s)://.');
    }
    out.imageUrl = imageUrl;
  }

  if (body.imageSource !== undefined) {
    out.imageSource = String(body.imageSource || '').trim() || 'Local studio product image';
  }

  if (body.specs !== undefined) {
    if (typeof body.specs !== 'object' || body.specs === null || Array.isArray(body.specs)) {
      throw new AppError(400, 'specs must be a key-value object.');
    }
    const cleanSpecs = {};
    for (const [k, v] of Object.entries(body.specs)) {
      const key = String(k).trim();
      const val = String(v ?? '').trim();
      if (key && val) {
        cleanSpecs[key] = val;
      }
    }
    out.specs = cleanSpecs;
  }

  if (body.tags !== undefined) {
    const rawTags = Array.isArray(body.tags)
      ? body.tags
      : String(body.tags || '').split(',');
    out.tags = [...new Set(rawTags.map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  }

  if (!partial) {
    out.isSample = Boolean(body.isSample);
  }

  return out;
}

// GET /api/products?q=&category=&minPrice=&maxPrice=&sort=&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    const {
      q = '',
      category = '',
      brand = '',
      minPrice,
      maxPrice,
      inStock,
      sort = 'price_asc',
      page = '1',
      limit = '12',
    } = req.query;

    const parsedPage = Math.max(1, Number.parseInt(page, 10) || 1);
    const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 12));

    const parsedMin = parsePositiveNumber(minPrice);
    const parsedMax = parsePositiveNumber(maxPrice);
    if (Number.isNaN(parsedMin) || Number.isNaN(parsedMax)) {
      throw new AppError(400, 'minPrice and maxPrice must be non-negative numbers.');
    }
    if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
      throw new AppError(400, 'minPrice cannot be greater than maxPrice.');
    }

    const filter = {};
    const trimmedCategory = String(category).trim();
    if (trimmedCategory && trimmedCategory.toLowerCase() !== 'all') {
      if (!ALLOWED_CATEGORIES.includes(trimmedCategory)) {
        throw new AppError(400, `Unsupported category "${trimmedCategory}".`);
      }
      filter.category = trimmedCategory;
    }

    const trimmedBrand = String(brand).trim();
    if (trimmedBrand) {
      filter.brand = new RegExp(`^${escapeRegex(trimmedBrand)}$`, 'i');
    }

    if (String(inStock).toLowerCase() === 'true') {
      filter.stock = { $gt: 0 };
    }

    const { tokens, detectedMaxPrice } = parseNaturalQuery(q);
    let effectiveMaxPrice = parsedMax;
    if (effectiveMaxPrice === null && detectedMaxPrice !== null) {
      effectiveMaxPrice = detectedMaxPrice;
    }

    if (parsedMin !== null || effectiveMaxPrice !== null) {
      filter.price = {};
      if (parsedMin !== null) filter.price.$gte = parsedMin;
      if (effectiveMaxPrice !== null) filter.price.$lte = effectiveMaxPrice;
    }

    if (tokens.length > 0) {
      const fullRegex = new RegExp(escapeRegex(String(q).trim()), 'i');
      const tokenClauses = tokens.map((token) => {
        const re = new RegExp(escapeRegex(token), 'i');
        return {
          $or: [
            { name: re },
            { brand: re },
            { category: re },
            { description: re },
            { tags: re },
          ],
        };
      });
      filter.$or = [
        { name: fullRegex },
        { description: fullRegex },
        { $and: tokenClauses },
      ];
    }

    const sortSpec = SORT_MAP[sort] || SORT_MAP.price_asc;
    const skip = (parsedPage - 1) * parsedLimit;

    const [items, total, categoryFacet, allCount] = await Promise.all([
      Product.find(filter).sort(sortSpec).skip(skip).limit(parsedLimit),
      Product.countDocuments(filter),
      Product.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Product.countDocuments({}),
    ]);

    const categories = ALLOWED_CATEGORIES.map((name) => {
      const found = categoryFacet.find((c) => c._id === name);
      return { name, count: found ? found.count : 0 };
    });

    res.json({
      items,
      pagination: {
        page: parsedPage,
        limit: parsedLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / parsedLimit)),
      },
      categories,
      catalogTotal: allCount,
      appliedQuery: {
        q: String(q).trim(),
        detectedMaxPrice: parsedMax === null ? detectedMaxPrice : null,
        effectiveMaxPrice,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id (supports MongoDB ObjectId or slug)
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = isValidObjectId(id)
      ? await Product.findById(id)
      : await Product.findOne({ slug: String(id).toLowerCase() });

    if (!product) {
      throw new AppError(404, 'Product not found.');
    }

    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// GET /api/products/:id/reviews
router.get('/:id/reviews', async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = isValidObjectId(id)
      ? await Product.findById(id)
      : await Product.findOne({ slug: String(id).toLowerCase() });

    if (!product) {
      throw new AppError(404, 'Product not found.');
    }

    const reviews = await Review.find({ productId: product._id }).sort({ createdAt: -1 });
    const count = reviews.length;
    const averageRating =
      count > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1))
        : null;

    res.json({ reviews, count, averageRating });
  } catch (err) {
    next(err);
  }
});

// POST /api/products/:id/reviews (authenticated customers/admins)
router.post('/:id/reviews', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const product = isValidObjectId(id)
      ? await Product.findById(id)
      : await Product.findOne({ slug: String(id).toLowerCase() });

    if (!product) {
      throw new AppError(404, 'Product not found.');
    }

    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment || '').trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError(400, 'Rating must be a whole number between 1 and 5.');
    }
    if (comment.length < 5 || comment.length > 1000) {
      throw new AppError(400, 'Review comment must be between 5 and 1000 characters.');
    }

    const review = await Review.create({
      productId: product._id,
      userId: req.user._id,
      authorName: req.user.name,
      rating,
      comment,
      isSample: false,
    });

    res.status(201).json({ review });
  } catch (err) {
    next(err);
  }
});

// POST /api/products (Admin only)
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const payload = validateProductPayload(req.body || {}, { partial: false });
    const existingSlug = await Product.findOne({ slug: payload.slug });
    if (existingSlug) {
      payload.slug = `${payload.slug}-${Date.now().toString(36).slice(-4)}`;
    }
    const product = await Product.create(payload);
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
});

// PUT /api/products/:id (Admin only)
router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError(400, 'Invalid product ID.');
    }
    const payload = validateProductPayload(req.body || {}, { partial: true });
    const product = await Product.findByIdAndUpdate(
      id,
      { $set: payload },
      { new: true, runValidators: true }
    );
    if (!product) {
      throw new AppError(404, 'Product not found.');
    }
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/products/:id (Admin only)
router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      throw new AppError(400, 'Invalid product ID.');
    }
    const deleted = await Product.findByIdAndDelete(id);
    if (!deleted) {
      throw new AppError(404, 'Product not found.');
    }
    res.json({ ok: true, deletedId: String(deleted._id) });
  } catch (err) {
    next(err);
  }
});

export default router;
