import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { askAssistant, fetchAssistantConfig } from '../api/client.js';
import { useCompare } from '../context/CompareContext.jsx';
import { formatINR } from '../utils/format.js';

const EXAMPLE_QUESTIONS = [
  'lightweight laptop for coding under 70000',
  'closed-back headphones under 9000',
  '27 inch 4K monitor IPS',
  'USB-C charger 100W for travel',
  'projector 8k under 10000',
];

export default function AssistantPage() {
  const [searchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';
  const focusedProductId = searchParams.get('productId') || '';
  const { isSelected, toggleProduct } = useCompare();

  const [config, setConfig] = useState({ mode: '', ragConfigured: false, loaded: false });
  const [input, setInput] = useState(initialQuery);
  const [messages, setMessages] = useState([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAssistantConfig()
      .then((res) => {
        if (active) setConfig({ ...res, loaded: true });
      })
      .catch(() => {
        if (active) setConfig({ mode: 'catalog-filter', ragConfigured: false, loaded: true });
      });
    return () => {
      active = false;
    };
  }, []);

  async function sendQuestion(text) {
    const trimmed = String(text || '').trim();
    if (trimmed.length < 2 || asking) return;

    setError('');
    setAsking(true);
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');

    try {
      const res = await askAssistant({
        message: trimmed,
        productId: focusedProductId || undefined,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.answer,
          products: res.products || [],
          mode: res.mode,
          detectedMaxPrice: res.detectedMaxPrice,
          notice: res.notice,
        },
      ]);
    } catch (err) {
      setError(err.message || 'Could not reach the shopping assistant.');
    } finally {
      setAsking(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendQuestion(input);
  }

  return (
    <section className="container assistant-page">
      <div className="page-head-row">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: '4px' }}>
            Catalog-grounded recommendations
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Shopping assistant
          </h1>
        </div>
        {config.loaded && (
          <span className={`mode-badge${config.ragConfigured ? ' rag' : ''}`}>
            {config.ragConfigured ? 'LangChain + Qdrant RAG' : 'Catalog filter mode'}
          </span>
        )}
      </div>

      {config.loaded && !config.ragConfigured && (
        <div className="inline-banner info" role="status">
          <strong>Direct MongoDB catalog-filter mode active.</strong> Responses still come strictly
          from stocked catalog items within your budget. Add{' '}
          <span className="mono">GEMINI_API_KEY</span>, <span className="mono">QDRANT_URL</span>,
          and <span className="mono">QDRANT_API_KEY</span> to{' '}
          <span className="mono">server/.env</span> and run{' '}
          <span className="mono">npm run ingest:qdrant</span> inside{' '}
          <span className="mono">server/</span> to enable full LangChain + Qdrant semantic answers.
        </div>
      )}

      <form onSubmit={handleSubmit} className="assistant-form" role="search">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about products, specs, or budget (e.g. lightweight laptop under 70000)"
          aria-label="Ask the shopping assistant"
        />
        <button type="submit" className="btn btn-primary btn-lg" disabled={asking || input.trim().length < 2}>
          {asking ? 'Searching...' : 'Ask'}
        </button>
      </form>

      <div className="prompt-chips" style={{ marginBottom: '22px' }}>
        <span className="prompt-chips-label">Try:</span>
        {EXAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip-btn"
            disabled={asking}
            onClick={() => sendQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>

      {error && (
        <div className="inline-banner error" role="alert">
          {error}
        </div>
      )}

      {messages.length === 0 && (
        <div className="state-box">
          <h2 className="state-title">Ask for what you need</h2>
          <p className="state-desc" style={{ marginBottom: 0 }}>
            Every answer links strictly to real products in the MongoDB catalog and respects any
            stated budget. If nothing matches, the assistant tells you directly instead of
            inventing items.
          </p>
        </div>
      )}

      <div className="assistant-thread">
        {messages.map((msg, idx) => (
          <article
            key={idx}
            className={`assistant-msg ${msg.role === 'user' ? 'msg-user' : 'msg-bot'}`}
          >
            <div className="msg-head">
              <span className="msg-role">{msg.role === 'user' ? 'You' : 'Assistant'}</span>
              {msg.detectedMaxPrice !== null && msg.detectedMaxPrice !== undefined && (
                <span className="mono msg-budget">
                  Budget cap: {formatINR(msg.detectedMaxPrice)}
                </span>
              )}
            </div>

            <p className="msg-text">{msg.text}</p>

            {msg.role === 'assistant' && msg.products && msg.products.length > 0 && (
              <div className="assistant-products-grid">
                {msg.products.map((product) => {
                  const comparing = isSelected(product._id);
                  return (
                    <div key={product._id} className="assistant-product-card">
                      <Link to={`/products/${product._id}`} className="assistant-product-img">
                        <img src={product.imageUrl} alt={product.name} />
                      </Link>
                      <div className="assistant-product-body">
                        <span className="product-brand">
                          {product.brand} &middot; {product.category}
                        </span>
                        <Link to={`/products/${product._id}`} className="assistant-product-title">
                          {product.name}
                        </Link>
                        <div className="assistant-product-foot">
                          <span className="mono" style={{ fontWeight: 700 }}>
                            {formatINR(product.price)}
                          </span>
                          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                            Stock: {product.stock}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                          <Link to={`/products/${product._id}`} className="btn btn-primary btn-sm">
                            View specs
                          </Link>
                          <button
                            type="button"
                            className={`btn btn-sm ${comparing ? 'btn-yellow' : 'btn-subtle'}`}
                            onClick={() => toggleProduct(product._id)}
                          >
                            {comparing ? 'Comparing' : 'Compare'}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        ))}

        {asking && (
          <div className="assistant-msg msg-bot">
            <span className="msg-role">Assistant</span>
            <p className="msg-text mono">Checking catalog records...</p>
          </div>
        )}
      </div>
    </section>
  );
}
