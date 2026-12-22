import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2 || name.length > 80) {
      throw new AppError(400, 'Name must be between 2 and 80 characters.');
    }
    if (!EMAIL_RE.test(email)) {
      throw new AppError(400, 'Enter a valid email address.');
    }
    if (password.length < 8) {
      throw new AppError(400, 'Password must be at least 8 characters.');
    }

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    // Role is always forced to customer on public registration
    const user = await User.create({
      name,
      email,
      passwordHash,
      role: 'customer',
    });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!EMAIL_RE.test(email) || !password) {
      throw new AppError(400, 'Email and password are required.');
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const token = signToken(user);
    res.json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toJSON() });
});

// POST /api/auth/logout (stateless JWT acknowledgement)
router.post('/logout', (_req, res) => {
  res.json({ ok: true });
});

export default router;
