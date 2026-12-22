import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

export default function CartPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const {
    items,
    itemCount,
    subtotal,
    loading,
    syncing,
    error,
    updateQuantity,
    removeItem,
    clearCart,
    refreshCart,
  } = useCart();

  if (authLoading) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice title="Checking session..." description="Verifying your account token." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Log in to view your cart"
          description="Your cart is saved to your account in MongoDB so it stays there whenever you log back in."
          action={
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <Link to="/login" state={{ from: '/cart' }} className="btn btn-primary">
                Log in
              </Link>
              <Link to="/register" state={{ from: '/cart' }} className="btn">
                Create account
              </Link>
            </div>
          }
        />
      </section>
    );
  }

  return (
    <section className="container" style={{ paddingBlock: '28px 48px' }}>
      <div className="page-head-row">
        <div>
          <p className="hero-eyebrow" style={{ marginBottom: '4px' }}>
            Saved to your account
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Cart ({itemCount})
          </h1>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            className="btn btn-subtle"
            disabled={syncing}
            onClick={clearCart}
          >
            Clear cart
          </button>
        )}
      </div>

      {error && (
        <div className="inline-banner error" role="alert" style={{ marginBottom: '16px' }}>
          {error}{' '}
          <button
            type="button"
            className="btn btn-subtle btn-sm"
            style={{ marginLeft: '8px' }}
            onClick={refreshCart}
          >
            Refresh
          </button>
        </div>
      )}

      {loading && (
        <StateNotice title="Loading cart..." description="Fetching server-calculated prices." />
      )}

      {!loading && items.length === 0 && (
        <StateNotice
          title="Your cart is empty"
          description="Browse the catalog and add products to save them here."
          action={
            <Link to="/" className="btn btn-primary">
              Browse catalog
            </Link>
          }
        />
      )}

      {!loading && items.length > 0 && (
        <div className="cart-layout">
          <div className="cart-items-col">
            {items.map((item) => (
              <article key={item.productId} className="cart-row">
                <Link to={`/products/${item.productId}`} className="cart-row-img">
                  <img src={item.product.imageUrl} alt={item.product.name} />
                </Link>

                <div className="cart-row-body">
                  <span className="product-brand">
                    {item.product.brand} &middot; {item.product.category}
                  </span>
                  <h2 className="cart-row-title">
                    <Link to={`/products/${item.productId}`}>{item.product.name}</Link>
                  </h2>
                  <p className="mono cart-row-unit">
                    {formatINR(item.unitPrice)} each &middot; {item.product.stock} in stock
                  </p>
                  {item.stockWarning && (
                    <p className="cart-stock-warn">{item.stockWarning}</p>
                  )}

                  <div className="cart-row-controls">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        disabled={syncing}
                        aria-label={`Decrease quantity of ${item.product.name}`}
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      >
                        &minus;
                      </button>
                      <span className="mono">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={syncing || item.quantity >= item.product.stock}
                        aria-label={`Increase quantity of ${item.product.name}`}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      className="btn btn-subtle btn-sm"
                      disabled={syncing}
                      onClick={() => removeItem(item.productId)}
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="cart-row-total mono">
                  {formatINR(item.lineTotal)}
                </div>
              </article>
            ))}
          </div>

          <aside className="cart-summary-col">
            <h2 className="display-font" style={{ margin: '0 0 12px', fontSize: '18px' }}>
              Order summary
            </h2>

            <dl className="summary-lines">
              <div>
                <dt>Items ({itemCount})</dt>
                <dd className="mono">{formatINR(subtotal)}</dd>
              </div>
              <div>
                <dt>Shipping</dt>
                <dd className="mono">Free</dd>
              </div>
              <div className="summary-total">
                <dt>Subtotal (server calculated)</dt>
                <dd className="mono">{formatINR(subtotal)}</dd>
              </div>
            </dl>

            <Link to="/checkout" className="btn btn-primary btn-lg" style={{ width: '100%' }}>
              Proceed to checkout
            </Link>
            <p className="summary-note">
              Razorpay test mode checkout — no real money is charged. All prices above are computed
              directly from MongoDB on the server.
            </p>
            <Link to="/" className="summary-back">
              &larr; Continue browsing
            </Link>
          </aside>
        </div>
      )}
    </section>
  );
}
