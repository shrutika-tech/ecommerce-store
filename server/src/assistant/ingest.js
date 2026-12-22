import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { QdrantClient } from '@qdrant/js-client-rest';
import { GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { connectDB } from '../config/db.js';
import { getAssistantConfig, isRagConfigured } from '../config/env.js';
import { Product } from '../models/Product.js';

export function productToDocumentText(product) {
  const specsObj =
    product.specs instanceof Map ? Object.fromEntries(product.specs) : product.specs || {};
  const specsLine = Object.entries(specsObj)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
  const tagsLine = Array.isArray(product.tags) ? product.tags.join(', ') : '';

  return [
    `Name: ${product.name}`,
    `Brand: ${product.brand}`,
    `Category: ${product.category}`,
    `Price: INR ${product.price}`,
    `Stock: ${product.stock}`,
    `Description: ${product.description}`,
    specsLine ? `Specs: ${specsLine}` : '',
    tagsLine ? `Tags: ${tagsLine}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function deterministicUuidFromMongoId(mongoId) {
  const hex = crypto.createHash('md5').update(String(mongoId)).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function ingestCatalogToQdrant({ disconnect = false } = {}) {
  if (!isRagConfigured()) {
    throw new Error(
      'Missing assistant config. Set GEMINI_API_KEY, QDRANT_URL, and QDRANT_API_KEY in server/.env before running npm run ingest:qdrant.'
    );
  }

  const cfg = getAssistantConfig();
  const products = await Product.find({});
  if (products.length === 0) {
    throw new Error('No products found in MongoDB. Run "npm run seed" first.');
  }

  const embeddings = new GoogleGenerativeAIEmbeddings({
    apiKey: cfg.geminiApiKey,
    model: cfg.embeddingModel,
  });

  const texts = products.map(productToDocumentText);
  const vectors = await embeddings.embedDocuments(texts);
  if (!vectors.length || !Array.isArray(vectors[0]) || vectors[0].length === 0) {
    throw new Error(
      `Embedding model "${cfg.embeddingModel}" returned empty vectors. Check GEMINI_API_KEY and GEMINI_EMBEDDING_MODEL in server/.env.`
    );
  }
  const vectorSize = vectors[0].length;

  const qdrant = new QdrantClient({
    url: cfg.qdrantUrl,
    apiKey: cfg.qdrantApiKey,
  });

  const existing = await qdrant.getCollections();
  const hasCollection = existing.collections.some((c) => c.name === cfg.qdrantCollection);

  if (!hasCollection) {
    await qdrant.createCollection(cfg.qdrantCollection, {
      vectors: {
        size: vectorSize,
        distance: 'Cosine',
      },
    });
  }

  // Ensure numeric filter index on price for fast budget filtering
  await qdrant
    .createPayloadIndex(cfg.qdrantCollection, {
      field_name: 'price',
      field_schema: 'integer',
    })
    .catch(() => {
      // Index may already exist
    });

  const points = products.map((product, i) => ({
    id: deterministicUuidFromMongoId(product._id),
    vector: vectors[i],
    payload: {
      productId: String(product._id),
      name: product.name,
      brand: product.brand,
      category: product.category,
      price: product.price,
      stock: product.stock,
      text: texts[i],
    },
  }));

  await qdrant.upsert(cfg.qdrantCollection, {
    wait: true,
    points,
  });

  if (disconnect) {
    await mongoose.disconnect();
  }

  return { count: points.length, collection: cfg.qdrantCollection, vectorSize };
}

const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/assistant/ingest.js');

if (isDirectRun) {
  connectDB()
    .then(async () => {
      const stats = await ingestCatalogToQdrant({ disconnect: true });
      console.log(
        `Qdrant ingest complete: ${stats.count} products indexed into "${stats.collection}" (dim=${stats.vectorSize}).`
      );
    })
    .catch((err) => {
      console.error('Qdrant ingest failed:', err.message);
      process.exit(1);
    });
}
