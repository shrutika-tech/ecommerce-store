import { QdrantClient } from '@qdrant/js-client-rest';
import { ChatGoogleGenerativeAI, GoogleGenerativeAIEmbeddings } from '@langchain/google-genai';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { Product } from '../models/Product.js';
import { getAssistantConfig, isRagConfigured } from '../config/env.js';
import { escapeRegex, isValidObjectId, parseNaturalQuery } from '../utils/validate.js';

function formatInr(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount) || 0);
}

function toProductSummary(product) {
  const json = typeof product.toJSON === 'function' ? product.toJSON() : product;
  return {
    _id: String(json._id),
    name: json.name,
    slug: json.slug,
    brand: json.brand,
    category: json.category,
    price: json.price,
    stock: json.stock,
    imageUrl: json.imageUrl,
    specs: json.specs || {},
  };
}

function buildProductContext(products) {
  return products
    .map((p) => {
      const specs = Object.entries(p.specs || {})
        .slice(0, 6)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      return `- ID: ${p._id} | Name: ${p.name} | Brand: ${p.brand} | Category: ${p.category} | Price: ${formatInr(p.price)} | Stock: ${p.stock} | Specs: ${specs} | Summary: ${p.description}`;
    })
    .join('\n');
}

function parseJsonResponse(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

export async function runCatalogFallback(question, { productId } = {}) {
  const { tokens, detectedMaxPrice } = parseNaturalQuery(question);

  const filter = {};
  if (detectedMaxPrice !== null) {
    filter.price = { $lte: detectedMaxPrice };
  }

  let matched = [];

  if (productId && isValidObjectId(productId) && tokens.length <= 2) {
    const focus = await Product.findById(productId);
    if (focus) {
      matched = [focus];
    }
  }

  if (matched.length === 0) {
    if (tokens.length > 0) {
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
      // Try strict AND match first
      matched = await Product.find({ ...filter, $and: tokenClauses })
        .sort({ price: 1 })
        .limit(6);

      // If strict AND found nothing, only relax if query shares meaningful category/product nouns
      if (matched.length === 0 && tokens.length >= 2) {
        const orMatches = await Product.find({ ...filter, $or: tokenClauses })
          .sort({ price: 1 })
          .limit(24);
        // Require at least 2 distinct token hits so unrelated queries honestly say "nothing matches"
        matched = orMatches
          .map((doc) => {
            const haystack = `${doc.name} ${doc.brand} ${doc.category} ${doc.description} ${(doc.tags || []).join(' ')}`.toLowerCase();
            const score = tokens.reduce((acc, tok) => acc + (haystack.includes(tok) ? 1 : 0), 0);
            return { doc, score };
          })
          .filter((entry) => entry.score >= 2)
          .sort((a, b) => b.score - a.score || a.doc.price - b.doc.price)
          .slice(0, 6)
          .map((entry) => entry.doc);
      }
    } else if (detectedMaxPrice !== null) {
      matched = await Product.find(filter).sort({ price: 1 }).limit(6);
    }
  }

  if (matched.length === 0) {
    const budgetText = detectedMaxPrice !== null ? ` under ${formatInr(detectedMaxPrice)}` : '';
    return {
      mode: 'catalog-filter',
      answer: `Nothing in the current catalog matches "${question}"${budgetText}. Try broader keywords (for example: laptop, headphones, monitor, keyboard, mouse, charger, or power bank) or adjust your budget.`,
      products: [],
      detectedMaxPrice,
      notice:
        'Running in direct MongoDB catalog-filter mode. Add GEMINI_API_KEY, QDRANT_URL, and QDRANT_API_KEY to server/.env and run "npm run ingest:qdrant" to enable LangChain + Qdrant semantic answers.',
    };
  }

  const summaries = matched.map(toProductSummary);
  const budgetNote = detectedMaxPrice !== null ? ` within ${formatInr(detectedMaxPrice)}` : '';
  const namesList = summaries
    .slice(0, 4)
    .map((p) => `${p.name} (${formatInr(p.price)})`)
    .join(', ');

  return {
    mode: 'catalog-filter',
    answer: `Found ${summaries.length} matching catalog item${summaries.length === 1 ? '' : 's'}${budgetNote}: ${namesList}. Select any card below to inspect specs or compare them.`,
    products: summaries,
    detectedMaxPrice,
    notice:
      'Running in direct MongoDB catalog-filter mode. Add GEMINI_API_KEY, QDRANT_URL, and QDRANT_API_KEY to server/.env and run "npm run ingest:qdrant" to enable LangChain + Qdrant semantic answers.',
  };
}

export async function askShoppingAssistant({ message, productId, deps } = {}) {
  const cleanMsg = String(message || '').trim();
  const { detectedMaxPrice } = parseNaturalQuery(cleanMsg);

  if (!deps && !isRagConfigured()) {
    return runCatalogFallback(cleanMsg, { productId });
  }

  const cfg = getAssistantConfig();
  const embeddings =
    deps?.embeddings ||
    new GoogleGenerativeAIEmbeddings({
      apiKey: cfg.geminiApiKey,
      model: cfg.embeddingModel,
    });

  const qdrant =
    deps?.qdrant ||
    new QdrantClient({
      url: cfg.qdrantUrl,
      apiKey: cfg.qdrantApiKey,
    });

  const llm =
    deps?.llm ||
    new ChatGoogleGenerativeAI({
      apiKey: cfg.geminiApiKey,
      model: cfg.chatModel,
      temperature: 0.1,
    });

  const queryVector = await embeddings.embedQuery(cleanMsg);
  const qdrantFilter =
    detectedMaxPrice !== null
      ? {
          must: [
            {
              key: 'price',
              range: { lte: detectedMaxPrice },
            },
          ],
        }
      : undefined;

  const searchResults = await qdrant.search(cfg.qdrantCollection, {
    vector: queryVector,
    limit: 6,
    filter: qdrantFilter,
    with_payload: true,
  });

  const candidateIds = searchResults
    .map((hit) => hit.payload?.productId)
    .filter((id) => id && isValidObjectId(id));

  if (productId && isValidObjectId(productId) && !candidateIds.includes(productId)) {
    candidateIds.unshift(productId);
  }

  if (candidateIds.length === 0) {
    const budgetText = detectedMaxPrice !== null ? ` under ${formatInr(detectedMaxPrice)}` : '';
    return {
      mode: 'rag',
      answer: `Nothing in the current catalog matches "${cleanMsg}"${budgetText}.`,
      products: [],
      detectedMaxPrice,
      notice: '',
    };
  }

  // Re-hydrate candidates strictly from MongoDB so prices & stock are always live
  const dbQuery = { _id: { $in: candidateIds } };
  if (detectedMaxPrice !== null) {
    dbQuery.price = { $lte: detectedMaxPrice };
  }
  const dbProducts = await Product.find(dbQuery);
  const dbMap = new Map(dbProducts.map((p) => [String(p._id), p]));
  const orderedProducts = candidateIds
    .map((id) => dbMap.get(String(id)))
    .filter(Boolean)
    .map(toProductSummary);

  if (orderedProducts.length === 0) {
    const budgetText = detectedMaxPrice !== null ? ` under ${formatInr(detectedMaxPrice)}` : '';
    return {
      mode: 'rag',
      answer: `Nothing in the current catalog matches "${cleanMsg}"${budgetText}.`,
      products: [],
      detectedMaxPrice,
      notice: '',
    };
  }

  const systemPrompt = [
    'You are the shopping assistant for KILO Electronics.',
    'STRICT RULES:',
    '1. Answer ONLY using the catalog products provided in the context below. Never invent products, specs, prices, discounts, or external items.',
    '2. Respect any budget limit stated by the user.',
    '3. If none of the provided products genuinely match what the user asked for, say clearly that nothing in the catalog matches and return an empty recommendedIds array.',
    '4. Use plain, direct language with no emojis or hype.',
    '5. Respond ONLY with valid JSON: {"answer": string, "recommendedIds": string[]}',
  ].join('\n');

  const userPrompt = [
    `Customer question: ${cleanMsg}`,
    detectedMaxPrice !== null ? `Detected max budget: ${formatInr(detectedMaxPrice)}` : '',
    '',
    'Retrieved catalog products:',
    buildProductContext(orderedProducts),
  ]
    .filter(Boolean)
    .join('\n');

  const aiResponse = await llm.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage(userPrompt),
  ]);

  const parsed = parseJsonResponse(
    typeof aiResponse?.content === 'string'
      ? aiResponse.content
      : Array.isArray(aiResponse?.content)
      ? aiResponse.content.map((c) => c?.text || '').join('')
      : ''
  );

  // Strict server-side anti-hallucination filter: only return real MongoDB products from candidate set
  const allowedMap = new Map(orderedProducts.map((p) => [p._id, p]));
  let recommendedProducts = [];
  let answer = '';

  if (parsed && typeof parsed.answer === 'string') {
    answer = parsed.answer.trim();
    const recIds = Array.isArray(parsed.recommendedIds) ? parsed.recommendedIds : [];
    recommendedProducts = [...new Set(recIds.map(String))]
      .map((id) => allowedMap.get(id))
      .filter(Boolean);
  } else {
    answer =
      typeof aiResponse?.content === 'string' && aiResponse.content.trim()
        ? aiResponse.content.trim()
        : 'Here are the closest matching products from the catalog.';
    recommendedProducts = orderedProducts.slice(0, 4);
  }

  return {
    mode: 'rag',
    answer,
    products: recommendedProducts,
    detectedMaxPrice,
    notice: '',
  };
}
