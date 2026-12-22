import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchProducts } from '../api/client.js';
import ProductCard from '../components/ProductCard.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

const TRY_PROMPTS = [
  'lightweight laptop for coding under 70000',
  'closed-back headphones under 9000',
  'mechanical keyboard tactile',
  '27 inch 4K monitor IPS',
  'USB-C charger 100W',
];

const PRICE_OPTIONS = [
  { label: 'Any price', value: '' },
  { label: 'Under ₹5,000', value: '5000' },
  { label: 'Under ₹10,000', value: '10000' },
  { label: 'Under ₹30,000', value: '30000' },
  { label: 'Under ₹70,000', value: '70000' },
];

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const activeQuery = searchParams.get('q') || '';
  const activeCategory = searchParams.get('category') || 'All';
  const activeMaxPrice = searchParams.get('maxPrice') || '';
  const activeSort = searchParams.get('sort') || 'price_asc';
  const activePage = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);

  const [inputValue, setInputValue] = useState(activeQuery);
  const [data, setData] = useState({
    items: [],
    pagination: { page: 1, limit: 8, total: 0, totalPages: 1 },
    categories: [],
    catalogTotal: 0,
    appliedQuery: { q: '', detectedMaxPrice: null, effectiveMaxPrice: null },
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setInputValue(activeQuery);
  }, [activeQuery]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    fetchProducts({
      q: activeQuery,
      category: activeCategory === 'All' ? '' : activeCategory,
      maxPrice: activeMaxPrice,
      sort: activeSort,
      page: activePage,
      limit: 8,
    })
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load products from the server.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeQuery, activeCategory, activeMaxPrice, activeSort, activePage]);

  function updateParams(patch) {
    const next = new URLSearchParams(searchParams);
    Object.entries(patch).forEach(([key, val]) => {
      if (val === '' || val === null || val === undefined || (key === 'category' && val === 'All')) {
        next.delete(key);
      } else {
        next.set(key, String(val));
      }
    });
    if (!Object.prototype.hasOwnProperty.call(patch, 'page')) {
      next.delete('page');
    }
    setSearchParams(next);
  }

  function handleSearchSubmit(e) {
    e.preventDefault();
    updateParams({ q: inputValue.trim() });
  }

  function handleResetAll() {
    setInputValue('');
    setSearchParams({});
  }

  const { items, pagination, categories, catalogTotal, appliedQuery } = data;
  const hasFilters = Boolean(activeQuery || activeCategory !== 'All' || activeMaxPrice);

  return (
    <>
      <section className="hero-section">
        <div className="container">
          <p className="hero-eyebrow">Electronics &middot; Spec-first catalog</p>
          <h1 className="hero-title">Describe what you need.</h1>
          <p className="hero-sub">
            Search by product name, specs, or plain description including budget (for example,
            &ldquo;under 70000&rdquo;). Every result comes directly from the catalog database.
          </p>

          <form onSubmit={handleSearchSubmit} className="hero-search-form" role="search">
            <input
              type="text"
              className="hero-search-input"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="e.g. lightweight laptop for coding under 70000"
              aria-label="Describe what you need"
            />
            {(inputValue || activeQuery) && (
              <button
                type="button"
                className="hero-search-clear"
                onClick={() => {
                  setInputValue('');
                  updateParams({ q: '' });
                }}
              >
                Clear
              </button>
            )}
            <button type="submit" className="btn btn-primary btn-lg">
              Find matches
            </button>
          </form>

          <div className="prompt-chips">
            <span className="prompt-chips-label">Try:</span>
            {TRY_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="chip-btn"
                onClick={() => {
                  setInputValue(prompt);
                  updateParams({ q: prompt, category: 'All', maxPrice: '' });
                }}
              >
                {prompt}
              </button>
            ))}
          </div>

          {appliedQuery?.detectedMaxPrice !== null && appliedQuery?.detectedMaxPrice !== undefined && (
            <p className="budget-note">
              Detected budget filter from your search:{' '}
              <strong className="mono">max {formatINR(appliedQuery.detectedMaxPrice)}</strong>
            </p>
          )}
        </div>
      </section>

      <section className="filter-band" aria-label="Catalog filters">
        <div className="container filter-inner">
          <div className="category-tabs">
            <button
              type="button"
              className={`cat-btn${activeCategory === 'All' ? ' active' : ''}`}
              onClick={() => updateParams({ category: 'All' })}
            >
              All ({catalogTotal})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                className={`cat-btn${activeCategory === cat.name ? ' active' : ''}`}
                onClick={() => updateParams({ category: cat.name })}
              >
                {cat.name} ({cat.count})
              </button>
            ))}
          </div>

          <div className="filter-controls">
            <label className="filter-field">
              <span>Max price</span>
              <select
                className="filter-select"
                value={activeMaxPrice}
                onChange={(e) => updateParams({ maxPrice: e.target.value })}
              >
                {PRICE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="filter-field">
              <span>Sort</span>
              <select
                className="filter-select"
                value={activeSort}
                onChange={(e) => updateParams({ sort: e.target.value })}
              >
                <option value="price_asc">Price: low to high</option>
                <option value="price_desc">Price: high to low</option>
                <option value="stock_desc">Stock: high to low</option>
                <option value="name_asc">Name: A to Z</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="catalog-section">
        <div className="container">
          <div className="catalog-meta">
            <span>
              {loading
                ? 'Loading products from MongoDB...'
                : `Showing ${items.length} of ${pagination.total} matching product${pagination.total === 1 ? '' : 's'} · Page ${pagination.page} of ${pagination.totalPages} · Tick Compare on 2–4 items to diff specs`}
            </span>
            <span className="mono" style={{ color: 'var(--ink)' }}>
              Prices in INR (₹)
            </span>
          </div>

          {loading && (
            <StateNotice
              title="Loading catalog..."
              description="Fetching products and stock counts from the backend API."
            />
          )}

          {!loading && error && (
            <StateNotice
              variant="error"
              title="Could not load catalog"
              description={`${error} Make sure the Express backend is running on port 5000 and MongoDB is connected and seeded.`}
              action={
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => updateParams({ page: activePage })}
                >
                  Retry
                </button>
              }
            />
          )}

          {!loading && !error && items.length === 0 && (
            <StateNotice
              title="No matching products found"
              description="Nothing in the current catalog matches your search and filters. Try removing a keyword or raising the maximum price."
              action={
                hasFilters && (
                  <button type="button" className="btn btn-primary" onClick={handleResetAll}>
                    Reset search and filters
                  </button>
                )
              }
            />
          )}

          {!loading && !error && items.length > 0 && (
            <>
              <div className="product-grid">
                {items.map((product) => (
                  <ProductCard key={product._id} product={product} />
                ))}
              </div>

              <div className="pagination-bar">
                <span style={{ color: 'var(--text-muted)' }}>
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                </span>
                <div className="pagination-buttons">
                  <button
                    type="button"
                    className="page-btn"
                    disabled={pagination.page <= 1}
                    onClick={() => updateParams({ page: pagination.page - 1 })}
                  >
                    Prev
                  </button>
                  {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      className={`page-btn${pageNum === pagination.page ? ' active' : ''}`}
                      onClick={() => updateParams({ page: pageNum })}
                    >
                      {pageNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="page-btn"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => updateParams({ page: pagination.page + 1 })}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </>
  );
}
