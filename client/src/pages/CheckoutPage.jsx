import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createOrder, fetchOrderConfig, verifyOrderPayment } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { items, subtotal, loading: cartLoading, refreshCart } = useCart();
  const navigate = useNavigate();

  const [config, setConfig] = useState({ razorpayConfigured: true, loading: true });
  const [address, setAddress] = useState({
    fullName: '',
    phone: '',
    pinCode: '',
    street: '',
    city: '',
    state: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (user?.name && !address.fullName) {
      setAddress((prev) => ({ ...prev, fullName: user.name }));
    }
  }, [user?.name]);

  useEffect(() => {
    let active = true;
    fetchOrderConfig()
      .then((res) => {
        if (active) setConfig({ ...res, loading: false });
      })
      .catch(() => {
        if (active) setConfig({ razorpayConfigured: false, loading: false });
      });
    return () => {
      active = false;
    };
  }, []);

  function handleFieldChange(field) {
    return (e) => {
      setAddress((prev) => ({ ...prev, [field]: e.target.value }));
    };
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    setSubmitting(true);

    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded) {
        throw new Error('Could not load Razorpay checkout script. Check your internet connection.');
      }

      setStatusMsg('Creating pending order on server...');
      const { order, razorpay } = await createOrder(address);

      setStatusMsg('Waiting for Razorpay test payment...');
      const options = {
        key: razorpay.keyId,
        amount: razorpay.amount,
        currency: razorpay.currency,
        name: 'KILO Electronics',
        description: `Order ${order._id.slice(-8).toUpperCase()} (Test mode)`,
        order_id: razorpay.orderId,
        prefill: {
          name: address.fullName,
          email: user?.email || '',
          contact: address.phone,
        },
        theme: {
          color: '#2434D6',
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setStatusMsg('');
            setError('Payment was cancelled. Your order remains pending in Order history.');
          },
        },
        handler: async (response) => {
          try {
            setStatusMsg('Verifying payment signature on server...');
            await verifyOrderPayment({
              orderId: order._id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            await refreshCart();
            navigate('/orders', {
              replace: true,
              state: {
                paidOrderId: order._id,
              },
            });
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment verification failed.');
            setStatusMsg('');
            setSubmitting(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failure) => {
        setError(failure?.error?.description || 'Test payment failed. Order remains pending.');
        setStatusMsg('');
        setSubmitting(false);
      });
      rzp.open();
    } catch (err) {
      setError(err.message || 'Could not start checkout.');
      setStatusMsg('');
      setSubmitting(false);
    }
  }

  if (authLoading || cartLoading) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice title="Loading checkout..." description="Checking your account and cart." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Log in to check out"
          description="Sign in to complete checkout and keep your order history."
          action={
            <Link to="/login" state={{ from: '/checkout' }} className="btn btn-primary">
              Log in
            </Link>
          }
        />
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Your cart is empty"
          description="Add products to your cart before proceeding to checkout."
          action={
            <Link to="/" className="btn btn-primary">
              Browse catalog
            </Link>
          }
        />
      </section>
    );
  }

  return (
    <>
      <div className="checkout-banner">
        <div className="container checkout-banner-inner">
          <div>
            <p className="hero-eyebrow" style={{ marginBottom: '2px' }}>
              Razorpay test mode only
            </p>
            <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
              Checkout
            </h1>
          </div>
          <span className="test-mode-badge">No real money is charged</span>
        </div>
      </div>

      <section className="container" style={{ paddingInline: 0 }}>
        <div className="checkout-grid">
          <form onSubmit={handleCheckoutSubmit} className="checkout-form-col">
            <h2 className="display-font checkout-step-title">1. Delivery address</h2>
            <p className="checkout-step-sub">
              Validated on the server before creating your pending order.
            </p>

            {!config.loading && !config.razorpayConfigured && (
              <div className="inline-banner info" role="status">
                <strong>Razorpay test keys not set yet.</strong> Add{' '}
                <span className="mono">RAZORPAY_KEY_ID</span> and{' '}
                <span className="mono">RAZORPAY_KEY_SECRET</span> (from your Razorpay Test Mode
                dashboard) to <span className="mono">server/.env</span> and restart the backend to
                open the payment modal.
              </div>
            )}

            {error && (
              <div className="inline-banner error" role="alert">
                {error}
              </div>
            )}

            {statusMsg && (
              <div className="inline-banner info" role="status">
                {statusMsg}
              </div>
            )}

            <div className="address-grid">
              <label className="form-field span-2">
                <span>Full name</span>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={handleFieldChange('fullName')}
                  placeholder="Aarav Mehta"
                />
              </label>

              <label className="form-field">
                <span>Phone number</span>
                <input
                  type="tel"
                  required
                  value={address.phone}
                  onChange={handleFieldChange('phone')}
                  placeholder="+91 98200 00000"
                />
              </label>

              <label className="form-field">
                <span>PIN code</span>
                <input
                  type="text"
                  required
                  value={address.pinCode}
                  onChange={handleFieldChange('pinCode')}
                  placeholder="411001"
                />
              </label>

              <label className="form-field span-2">
                <span>Street address</span>
                <input
                  type="text"
                  required
                  value={address.street}
                  onChange={handleFieldChange('street')}
                  placeholder="14 MG Road, Camp"
                />
              </label>

              <label className="form-field">
                <span>City</span>
                <input
                  type="text"
                  required
                  value={address.city}
                  onChange={handleFieldChange('city')}
                  placeholder="Pune"
                />
              </label>

              <label className="form-field">
                <span>State</span>
                <input
                  type="text"
                  required
                  value={address.state}
                  onChange={handleFieldChange('state')}
                  placeholder="Maharashtra"
                />
              </label>
            </div>

            <div className="checkout-flow-notes">
              <h2 className="display-font checkout-step-title">2. Payment verification flow</h2>
              <ol>
                <li>
                  Click <strong>Pay with Razorpay (Test)</strong> to call{' '}
                  <span className="mono">POST /api/orders</span>.
                </li>
                <li>
                  The server recalculates prices from MongoDB and creates a <strong>pending</strong>{' '}
                  order.
                </li>
                <li>
                  After the Razorpay test modal returns a payment signature,{' '}
                  <span className="mono">POST /api/orders/verify</span> validates the HMAC-SHA256
                  signature.
                </li>
                <li>
                  Only after valid server verification is the order marked <strong>paid</strong> and
                  your cart cleared.
                </li>
              </ol>
            </div>

            <div className="checkout-mobile-pay">
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                style={{ width: '100%' }}
                disabled={submitting || !config.razorpayConfigured}
              >
                {submitting
                  ? 'Processing...'
                  : `Pay ${formatINR(subtotal)} with Razorpay (Test)`}
              </button>
            </div>
          </form>

          <aside className="checkout-summary-col">
            <h2 className="display-font" style={{ margin: '0 0 12px', fontSize: '18px' }}>
              Order summary
            </h2>

            <div className="checkout-items-box">
              {items.map((item) => (
                <div className="checkout-item-row" key={item.productId}>
                  <div>
                    <p className="checkout-item-name">{item.product.name}</p>
                    <p className="checkout-item-meta mono">
                      Qty {item.quantity} &times; {formatINR(item.unitPrice)}
                    </p>
                  </div>
                  <span className="mono" style={{ fontWeight: 700 }}>
                    {formatINR(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <dl className="summary-lines">
              <div>
                <dt>Items subtotal</dt>
                <dd className="mono">{formatINR(subtotal)}</dd>
              </div>
              <div>
                <dt>Shipping</dt>
                <dd className="mono">Free</dd>
              </div>
              <div className="summary-total">
                <dt>Total (server calculated)</dt>
                <dd className="mono">{formatINR(subtotal)}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={handleCheckoutSubmit}
              className="btn btn-primary btn-lg checkout-desktop-pay"
              style={{ width: '100%' }}
              disabled={submitting || !config.razorpayConfigured}
            >
              {submitting
                ? 'Processing...'
                : `Pay ${formatINR(subtotal)} with Razorpay (Test)`}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontSize: '12px' }}>
              <Link to="/cart" className="summary-back">
                &larr; Back to cart
              </Link>
              <Link to="/orders" className="summary-back">
                Order history
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
