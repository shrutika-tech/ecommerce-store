import { Router } from 'express';
import { isRagConfigured } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { askShoppingAssistant } from '../assistant/rag.js';

const router = Router();

// GET /api/assistant/config (never exposes API keys)
router.get('/config', (_req, res) => {
  res.json({
    ragConfigured: isRagConfigured(),
    mode: isRagConfigured() ? 'rag' : 'catalog-filter',
  });
});

// POST /api/assistant (open to visitors and logged-in customers)
router.post('/', async (req, res, next) => {
  try {
    const message = String(req.body?.message || '').trim();
    const productId = req.body?.productId ? String(req.body.productId).trim() : undefined;

    if (message.length < 2) {
      throw new AppError(400, 'Please enter a question (at least 2 characters).');
    }
    if (message.length > 500) {
      throw new AppError(400, 'Question must be 500 characters or fewer.');
    }

    const result = await askShoppingAssistant({
      message,
      productId,
      deps: req.app.locals.assistantDeps,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

export default router;
