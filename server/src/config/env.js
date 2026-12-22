import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
};

export function assertDbConfig() {
  if (!env.mongodbUri) {
    throw new Error(
      'Missing MONGODB_URI. Copy server/.env.example to server/.env and set MONGODB_URI (local MongoDB or MongoDB Atlas).'
    );
  }
}

export function assertJwtConfig() {
  if (!env.jwtSecret || env.jwtSecret.length < 16) {
    throw new Error(
      'Missing or weak JWT_SECRET. Set JWT_SECRET (at least 32 random chars) in server/.env.'
    );
  }
}

export function isRazorpayConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function getRazorpayConfig() {
  return {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
  };
}

export function getAssistantConfig() {
  return {
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    chatModel: process.env.GEMINI_CHAT_MODEL || 'gemini-2.5-flash',
    embeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
    qdrantUrl: process.env.QDRANT_URL || '',
    qdrantApiKey: process.env.QDRANT_API_KEY || '',
    qdrantCollection: process.env.QDRANT_COLLECTION || 'kilo_products',
  };
}

export function isRagConfigured() {
  const cfg = getAssistantConfig();
  return Boolean(cfg.geminiApiKey && cfg.qdrantUrl && cfg.qdrantApiKey);
}
