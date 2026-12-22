import { Link } from 'react-router-dom';
import { useCompare } from '../context/CompareContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { getCompareRows } from '../utils/format.js';

export default function ComparePage() {
  const { selectedIds, products, loading, error, removeProduct, clearCompare } = useCompare();
  const rows = getCompareRows(products);

  return (
    <section className="container" style={{ paddingBlock: '28px 48px' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: '12px',
          paddingBottom: '16px',
          borderBottom: '2px solid var(--ink)',
          marginBottom: '20px',
        }}
      >
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: '4px' }}>
            Side-by-side specification diff
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Compare products ({selectedIds.length})
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: 600,
              marginRight: '6px',
            }}
          >
            <span
              style={{
                width: '12px',
                height: '12px',
                background: 'var(--yellow)',
                border: '1px solid var(--ink)',
                display: 'inline-block',
              }}
            />
            Rows that differ
          </span>
          {selectedIds.length > 0 && (
            <button type="button" className="btn btn-subtle" onClick={clearCompare}>
              Clear all
            </button>
          )}
          <Link to="/" className="btn btn-primary">
            Add products
          </Link>
        </div>
      </div>

      {loading && (
        <StateNotice
          title="Loading selected products..."
          description="Fetching each product from GET /api/products/:id."
        />
      )}

      {!loading && error && (
        <StateNotice variant="error" title="Could not load comparison" description={error} />
      )}

      {!loading && !error && products.length === 0 && (
        <StateNotice
          title="No products selected for comparison"
          description="Go back to the catalog and tick “Add to compare” on 2 to 4 products to line up their specs and highlight differences."
          action={
            <Link to="/" className="btn btn-primary">
              Browse catalog
            </Link>
          }
        />
      )}

      {!loading && !error && products.length > 0 && (
        <div className="compare-table-wrap" style={{ border: '1px solid var(--grey)' }}>
          <table className="compare-table">
            <thead>
              <tr>
                <th style={{ width: '170px', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  Spec
                </th>
                {products.map((product) => (
                  <th key={product._id}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <Link
                        to={`/products/${product._id}`}
                        style={{
                          display: 'block',
                          background: 'var(--surface-subtle)',
                          border: '1px solid var(--grey)',
                          padding: '10px',
                        }}
                      >
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          style={{ width: '100%', height: '110px', objectFit: 'contain' }}
                        />
                      </Link>
                      <div className="compare-col-head">
                        <Link to={`/products/${product._id}`} className="compare-col-link">
                          {product.name}
                        </Link>
                        <button
                          type="button"
                          className="compare-remove"
                          onClick={() => removeProduct(product._id)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className={row.differs ? 'row-diff' : ''}>
                  <td className="spec-label-cell">
                    {row.label}
                    {row.differs ? ' *' : ''}
                  </td>
                  {row.values.map((val, idx) => (
                    <td key={`${row.key}-${products[idx]._id}`} className="val-cell mono">
                      {val}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
