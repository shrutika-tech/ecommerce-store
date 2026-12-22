import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createProduct,
  deleteProduct,
  fetchAdminOrders,
  fetchProducts,
  updateAdminOrderStatus,
  updateProduct,
} from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

const CATEGORIES = ['Laptops', 'Audio', 'Monitors', 'Peripherals', 'Power'];
const ORDER_STATUSES = ['pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled'];
const STUDIO_IMAGES = [
  { label: 'Laptop studio', value: '/images/laptop-studio.jpg' },
  { label: 'Headphones studio', value: '/images/headphones-studio.jpg' },
  { label: 'Earbuds studio', value: '/images/earbuds-studio.jpg' },
  { label: 'Monitor studio', value: '/images/monitor-studio.jpg' },
  { label: 'Keyboard studio', value: '/images/keyboard-studio.jpg' },
  { label: 'Mouse studio', value: '/images/mouse-studio.jpg' },
  { label: 'Charger studio', value: '/images/charger-studio.jpg' },
  { label: 'Webcam studio', value: '/images/webcam-studio.jpg' },
  { label: 'Power bank studio', value: '/images/powerbank-studio.jpg' },
];

const EMPTY_FORM = {
  name: '',
  brand: '',
  category: 'Laptops',
  price: '',
  stock: '5',
  imageUrl: '/images/laptop-studio.jpg',
  description: '',
  specsText: 'Processor: \nMemory: \nStorage: ',
  tagsText: '',
};

function specsObjectToText(specs = {}) {
  return Object.entries(specs)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}

function parseSpecsText(text) {
  const out = {};
  for (const line of String(text || '').split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (key && val) out[key] = val;
  }
  return out;
}

export default function AdminPage() {
  const { user, isAuthenticated, isAdmin, loading: authLoading } = useAuth();
  const [tab, setTab] = useState('products');

  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [orderFilter, setOrderFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchProducts({ limit: 100, sort: 'newest' });
      setProducts(res.items || []);
    } catch (err) {
      setError(err.message || 'Could not load products.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async (status = orderFilter) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminOrders(status);
      setOrders(res.orders || []);
    } catch (err) {
      setError(err.message || 'Could not load orders.');
    } finally {
      setLoading(false);
    }
  }, [orderFilter]);

  useEffect(() => {
    if (!isAdmin) return;
    if (tab === 'products') loadProducts();
    else loadOrders(orderFilter);
  }, [isAdmin, tab, orderFilter, loadProducts, loadOrders]);

  function startEdit(product) {
    setEditingId(product._id);
    setForm({
      name: product.name || '',
      brand: product.brand || '',
      category: product.category || 'Laptops',
      price: String(product.price ?? ''),
      stock: String(product.stock ?? 0),
      imageUrl: product.imageUrl || '/images/laptop-studio.jpg',
      description: product.description || '',
      specsText: specsObjectToText(product.specs || {}),
      tagsText: Array.isArray(product.tags) ? product.tags.join(', ') : '',
    });
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function resetForm() {
    setEditingId('');
    setForm(EMPTY_FORM);
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      name: form.name.trim(),
      brand: form.brand.trim(),
      category: form.category,
      price: Number(form.price),
      stock: Number.parseInt(form.stock, 10),
      imageUrl: form.imageUrl.trim(),
      description: form.description.trim(),
      specs: parseSpecsText(form.specsText),
      tags: form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    };

    try {
      if (editingId) {
        await updateProduct(editingId, payload);
        setNotice(`Updated "${payload.name}".`);
      } else {
        await createProduct(payload);
        setNotice(`Created "${payload.name}".`);
      }
      resetForm();
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Could not save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete "${product.name}" from the catalog?`)) return;
    setError('');
    setNotice('');
    try {
      await deleteProduct(product._id);
      if (editingId === product._id) resetForm();
      setNotice(`Deleted "${product.name}".`);
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Could not delete product.');
    }
  }

  async function handleStatusChange(orderId, nextStatus) {
    setError('');
    setNotice('');
    try {
      await updateAdminOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, status: nextStatus } : o))
      );
      setNotice(`Order #${orderId.slice(-8).toUpperCase()} updated to "${nextStatus}".`);
    } catch (err) {
      setError(err.message || 'Could not update order status.');
    }
  }

  if (authLoading) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice title="Checking session..." description="Verifying account permissions." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Log in required"
          description="Sign in with an admin account to manage products and orders."
          action={
            <Link to="/login" state={{ from: '/admin' }} className="btn btn-primary">
              Log in
            </Link>
          }
        />
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          variant="error"
          title="Admin access required (403)"
          description={`You are signed in as ${user.email} (${user.role}). Promote an account to admin from server/ using: npm run seed:admin -- --email ${user.email}`}
          action={
            <Link to="/" className="btn btn-primary">
              Return to catalog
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
            Role-verified management
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Admin dashboard
          </h1>
        </div>

        <div className="admin-tabs">
          <button
            type="button"
            className={`cat-btn${tab === 'products' ? ' active' : ''}`}
            onClick={() => {
              setNotice('');
              setError('');
              setTab('products');
            }}
          >
            Products ({products.length})
          </button>
          <button
            type="button"
            className={`cat-btn${tab === 'orders' ? ' active' : ''}`}
            onClick={() => {
              setNotice('');
              setError('');
              setTab('orders');
            }}
          >
            Orders ({orders.length})
          </button>
        </div>
      </div>

      {notice && (
        <div className="inline-banner info" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="inline-banner error" role="alert">
          {error}
        </div>
      )}

      {tab === 'products' && (
        <div className="admin-products-layout">
          <form onSubmit={handleSaveProduct} className="admin-form-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 className="display-font" style={{ margin: 0, fontSize: '18px' }}>
                {editingId ? 'Edit product' : 'Add product'}
              </h2>
              {editingId && (
                <button type="button" className="btn btn-subtle btn-sm" onClick={resetForm}>
                  Cancel edit
                </button>
              )}
            </div>

            <div className="admin-form-grid">
              <label className="form-field span-2">
                <span>Product name</span>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. ThinkPad X1 Carbon Gen 12"
                />
              </label>

              <label className="form-field">
                <span>Brand</span>
                <input
                  type="text"
                  required
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                  placeholder="Lenovo"
                />
              </label>

              <label className="form-field">
                <span>Category</span>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="form-field">
                <span>Price (INR)</span>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                />
              </label>

              <label className="form-field">
                <span>Stock count</span>
                <input
                  type="number"
                  required
                  min="0"
                  step="1"
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                />
              </label>

              <label className="form-field span-2">
                <span>Image path or URL</span>
                <select
                  value={STUDIO_IMAGES.some((i) => i.value === form.imageUrl) ? form.imageUrl : ''}
                  onChange={(e) => {
                    if (e.target.value) setForm((f) => ({ ...f, imageUrl: e.target.value }));
                  }}
                >
                  {STUDIO_IMAGES.map((img) => (
                    <option key={img.value} value={img.value}>
                      {img.label} ({img.value})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={form.imageUrl}
                  onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))}
                  placeholder="/images/laptop-studio.jpg"
                  style={{ marginTop: '4px' }}
                />
              </label>

              <label className="form-field span-2">
                <span>Description</span>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </label>

              <label className="form-field span-2">
                <span>Specifications (one Key: Value per line)</span>
                <textarea
                  rows={4}
                  className="mono"
                  style={{ fontSize: '12px' }}
                  value={form.specsText}
                  onChange={(e) => setForm((f) => ({ ...f, specsText: e.target.value }))}
                />
              </label>

              <label className="form-field span-2">
                <span>Search tags (comma separated)</span>
                <input
                  type="text"
                  value={form.tagsText}
                  onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                  placeholder="laptop, lightweight, coding"
                />
              </label>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-lg"
              style={{ width: '100%', marginTop: '14px' }}
              disabled={saving}
            >
              {saving ? 'Saving...' : editingId ? 'Save changes' : 'Create product'}
            </button>
          </form>

          <div className="admin-table-wrap">
            {loading && products.length === 0 ? (
              <StateNotice title="Loading products..." />
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <img
                            src={product.imageUrl}
                            alt=""
                            style={{
                              width: '44px',
                              height: '34px',
                              objectFit: 'contain',
                              background: 'var(--surface-subtle)',
                              border: '1px solid var(--grey)',
                              flexShrink: 0,
                            }}
                          />
                          <div>
                            <Link
                              to={`/products/${product._id}`}
                              style={{ fontWeight: 700, textDecoration: 'none', color: 'var(--ink)' }}
                            >
                              {product.name}
                            </Link>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                              {product.brand}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{product.category}</td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {formatINR(product.price)}
                      </td>
                      <td className="mono">{product.stock}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            type="button"
                            className="btn btn-subtle btn-sm"
                            onClick={() => startEdit(product)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-subtle btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => handleDeleteProduct(product)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px' }}>
            <button
              type="button"
              className={`cat-btn${orderFilter === 'all' ? ' active' : ''}`}
              onClick={() => setOrderFilter('all')}
            >
              All
            </button>
            {ORDER_STATUSES.map((st) => (
              <button
                key={st}
                type="button"
                className={`cat-btn${orderFilter === st ? ' active' : ''}`}
                onClick={() => setOrderFilter(st)}
                style={{ textTransform: 'capitalize' }}
              >
                {st}
              </button>
            ))}
          </div>

          {loading ? (
            <StateNotice title="Loading orders..." />
          ) : orders.length === 0 ? (
            <StateNotice
              title="No orders match this filter"
              description="Customer orders appear here after checkout creates a pending order."
            />
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => (
                    <tr key={order._id}>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        #{order._id.slice(-8).toUpperCase()}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{order.userId?.name || order.address?.fullName}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                          {order.userId?.email || ''}
                        </div>
                      </td>
                      <td>
                        {order.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>
                        {formatINR(order.total)}
                      </td>
                      <td className="mono" style={{ fontSize: '11px' }}>
                        {order.paymentId || 'unverified'}
                      </td>
                      <td>
                        <select
                          className="filter-select"
                          value={order.status}
                          aria-label={`Status for order ${order._id}`}
                          onChange={(e) => handleStatusChange(order._id, e.target.value)}
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
