import mongoose from 'mongoose';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'with', 'and', 'or', 'to', 'of', 'in', 'on', 'at', 'by',
  'i', 'me', 'my', 'need', 'want', 'looking', 'find', 'show', 'best', 'good', 'great',
  'that', 'this', 'under', 'below', 'less', 'than', 'budget', 'around', 'upto', 'up',
  'rs', 'inr', 'rupees', 'price', 'max', 'about', 'cheap', 'affordable', 'something',
]);

export function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === String(id);
}

export function parsePositiveNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return NaN;
  return num;
}

export function parseNaturalQuery(rawQuery) {
  const cleaned = String(rawQuery || '').trim();
  if (!cleaned) {
    return { tokens: [], detectedMaxPrice: null };
  }

  let detectedMaxPrice = null;
  // Detect patterns like "under 70000", "below ₹8,000", "max 15k", "budget 50k"
  const pricePattern = /(?:under|below|less\s+than|max|upto|up\s+to|budget|<=)\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/i;
  const match = cleaned.match(pricePattern);
  if (match) {
    const base = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(base) && base > 0) {
      detectedMaxPrice = match[2] ? base * 1000 : base;
    }
  }

  const withoutPrice = match ? cleaned.replace(match[0], ' ') : cleaned;
  const tokens = withoutPrice
    .toLowerCase()
    .replace(/[₹,()]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9+."-]/g, ''))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  return { tokens: [...new Set(tokens)].slice(0, 8), detectedMaxPrice };
}
