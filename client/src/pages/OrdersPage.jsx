import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { fetchOrders } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

function formatDate(dateStr) {
  if (!dateStr) return '';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(dateStr));
}

export default function OrdersPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const location = useLocation();
  const paidOrderId = location.state?.paidOrderId || '';

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError('');
    fetchOrders()
      .then((res) => {
        if (!active) return;
        setOrders(res.orders || []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load orders.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  if (authLoading) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice title="Checking session..." description="Verifying your account." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Log in to view order history"
          description="Orders are linked to your customer account."
          action={
            <Link to="/login" state={{ from: '/orders' }} className="btn btn-primary">
              Log in
            </Link>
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
            Account records
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Order history ({orders.length})
          </h1>
        </div>
        <Link to="/" className="btn btn-subtle">
          Continue shopping
        </Link>
      </div>

      {paidOrderId && (
        <div className="inline-banner info" role="status" style={{ marginBottom: '18px' }}>
          Payment verified on the server. Order{' '}
          <strong className="mono">{paidOrderId.slice(-8).toUpperCase()}</strong> is now marked{' '}
          <strong>paid</strong>.
        </div>
      )}

      {loading && (
        <StateNotice title="Loading orders..." description="Fetching your order history from MongoDB." />
      )}

      {!loading && error && (
        <StateNotice variant="error" title="Could not load orders" description={error} />
      )}

      {!loading && !error && orders.length === 0 && (
        <StateNotice
          title="No orders yet"
          description="When you place an order through checkout, it will appear here with its live payment and fulfilment status."
          action={
            <Link to="/" className="btn btn-primary">
              Browse catalog
            </Link>
          }
        />
      )}

      {!loading && !error && orders.length > 0 && (
        <div className="orders-list">
          {orders.map((order) => (
            <article key={order._id} className="order-card">
              <div className="order-card-head">
                <div className="order-head-left">
                  <span className="mono order-id">
                    #{order._id.slice(-8).toUpperCase()}
                  </span>
                  <span className={`order-status status-${order.status}`}>
                    {order.status}
                  </span>
                  <span className="order-date">{formatDate(order.createdAt)}</span>
                </div>
                <span className="mono order-total">{formatINR(order.total)}</span>
              </div>

              <div className="order-card-body">
                <div className="order-items-table">
                  {order.items.map((item) => (
                    <div key={`${order._id}-${item.productId}`} className="order-line-item">
                      <div>
                        <Link to={`/products/${item.productId}`} className="order-item-link">
                          {item.name}
                        </Link>
                        <span className="mono order-item-qty">
                          Qty {item.quantity} &times; {formatINR(item.price)} (at purchase)
                        </span>
                      </div>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {formatINR(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="order-meta-foot">
                  <div>
                    <strong>Ship to:</strong> {order.address?.fullName}, {order.address?.street},{' '}
                    {order.address?.city}, {order.address?.state} {order.address?.pinCode} (
                    {order.address?.phone})
                  </div>
                  {order.paymentId ? (
                    <div className="mono">
                      Payment ID: <strong>{order.paymentId}</strong>
                    </div>
                  ) : (
                    <div className="mono">Payment not yet verified</div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
