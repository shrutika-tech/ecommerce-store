import jwt from 'jsonwebtoken';
import { env, assertJwtConfig } from '../config/env.js';
import { User } from '../models/User.js';
import { AppError } from './errorHandler.js';

export function signToken(user) {
  assertJwtConfig();
  return jwt.sign(
    { sub: String(user._id), role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

export async function requireAuth(req, _res, next) {
  try {
    assertJwtConfig();
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      throw new AppError(401, 'Please log in to continue.');
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'Missing authentication token.');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw new AppError(401, 'Your session has expired. Please log in again.');
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      throw new AppError(401, 'Account not found. Please log in again.');
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAdmin(req, _res, next) {
  if (!req.user) {
    return next(new AppError(401, 'Authentication required.'));
  }
  if (req.user.role !== 'admin') {
    return next(new AppError(403, 'Admin access required.'));
  }
  return next();
}
