import { Link } from 'react-router-dom';
import { useCompare } from '../context/CompareContext.jsx';
import { getCompareRows } from '../utils/format.js';

export default function CompareTray() {
  const {
    selectedIds,
    products,
    loading,
    error,
    notice,
    trayExpanded,
    setTrayExpanded,
    removeProduct,
    clearCompare,
  } = useCompare();

  if (selectedIds.length === 0) {
    return null;
  }

  const rows = getCompareRows(products);

  return (
    <aside className="compare-tray" aria-label="Product comparison tray">
      <div className="compare-tray-bar">
        <div className="container compare-tray-bar-inner">
          <div className="compare-tray-meta">
            <strong style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Compare tray
            </strong>
            <span className="mono" style={{ color: 'var(--yellow)' }}>
              {selectedIds.length} selected
            </span>
            <span className="diff-legend">
              <span className="diff-swatch" aria-hidden="true" />
              Highlighted rows differ
            </span>
          </div>

          <div className="compare-tray-actions">
            <Link to="/compare" className="btn btn-yellow btn-sm">
              Full view
            </Link>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              onClick={clearCompare}
            >
              Clear
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setTrayExpanded((v) => !v)}
            >
              {trayExpanded ? 'Hide table' : 'Show table'}
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div className="container" style={{ paddingBlock: '8px', fontSize: '12px', color: 'var(--ink)', background: 'var(--surface-band)' }}>
          {notice}
        </div>
      )}

      {trayExpanded && (
        <div className="compare-tray-body">
          <div className="container">
            {loading && <p className="mono" style={{ margin: 0, fontSize: '12px' }}>Loading live specs from API...</p>}
            {!loading && error && (
              <p style={{ margin: 0, fontSize: '12px', color: 'var(--danger)' }}>{error}</p>
            )}
            {!loading && !error && products.length > 0 && (
              <div className="compare-table-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th style={{ width: '160px', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)' }}>
                        Spec
                      </th>
                      {products.map((product) => (
                        <th key={product._id}>
                          <div className="compare-col-head">
                            <Link to={`/products/${product._id}`} className="compare-col-link">
                              {product.name}
                            </Link>
                            <button
                              type="button"
                              className="compare-remove"
                              onClick={() => removeProduct(product._id)}
                              aria-label={`Remove ${product.name} from compare`}
                            >
                              Remove
                            </button>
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
          </div>
        </div>
      )}
    </aside>
  );
}
