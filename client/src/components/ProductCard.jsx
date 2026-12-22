import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { useWishlist } from '../context/WishlistContext.jsx';
import { formatINR } from '../utils/format.js';

export default function ProductCard({ product }) {
  const { isSelected, toggleProduct } = useCompare();
  const { isSaved, toggleSaved } = useWishlist();
  const { addItem } = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [adding, setAdding] = useState(false);
  const [savingWish, setSavingWish] = useState(false);
  const [feedback, setFeedback] = useState('');

  const comparing = isSelected(product._id);
  const saved = isSaved(product._id);
  const specEntries = Object.entries(product.specs || {}).slice(0, 3);
  const inStock = product.stock > 0;
  const lowStock = inStock && product.stock <= 3;

  async function handleAdd() {
    setFeedback('');
    setAdding(true);
    try {
      await addItem(product._id, 1);
      setFeedback('Added');
      setTimeout(() => setFeedback(''), 1800);
    } catch (err) {
      if (err.needsAuth) {
        navigate('/login', {
          state: {
            from: location.pathname + location.search,
            notice: `Log in to add "${product.name}" to your cart.`,
          },
        });
        return;
      }
      setFeedback(err.message || 'Error');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleWish(e) {
    e.preventDefault();
    e.stopPropagation();
    setSavingWish(true);
    try {
      await toggleSaved(product._id);
    } catch (err) {
      if (err.needsAuth) {
        navigate('/login', {
          state: {
            from: location.pathname + location.search,
            notice: `Log in to save "${product.name}" to your wishlist.`,
          },
        });
      }
    } finally {
      setSavingWish(false);
    }
  }

  return (
    <article className="product-card">
      <div className="product-card-media-wrap">
        <Link to={`/products/${product._id}`} className="product-card-media">
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            width="400"
            height="300"
          />
          {comparing && <span className="compare-flag">Comparing</span>}
          {!comparing && lowStock && (
            <span className="low-stock-flag">Only {product.stock} left</span>
          )}
        </Link>
        <button
          type="button"
          disabled={savingWish}
          onClick={handleToggleWish}
          className={`wish-card-btn${saved ? ' saved' : ''}`}
          aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        >
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>

      <div className="product-card-body">
        <div className="product-meta-row">
          <span className="product-brand">
            {product.brand} &middot; {product.category}
          </span>
          <span className={`product-stock${inStock ? '' : ' out'}`}>
            {inStock ? `In stock (${product.stock})` : 'Out of stock'}
          </span>
        </div>

        <h2 className="product-title">
          <Link to={`/products/${product._id}`}>{product.name}</Link>
        </h2>

        {specEntries.length > 0 && (
          <dl className="card-spec-list mono">
            {specEntries.map(([label, value]) => (
              <div className="card-spec-row" key={label}>
                <dt>{label}</dt>
                <dd title={String(value)}>{String(value)}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="product-price-row">
          <span className="product-price">{formatINR(product.price)}</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!inStock || adding}
            onClick={handleAdd}
          >
            {feedback === 'Added' ? 'Added' : adding ? '...' : inStock ? 'Add' : 'Sold out'}
          </button>
        </div>

        {feedback && feedback !== 'Added' && (
          <p className="card-error-text">{feedback}</p>
        )}

        <label className="compare-check">
          <input
            type="checkbox"
            checked={comparing}
            onChange={() => toggleProduct(product._id)}
          />
          <span>Add to compare</span>
        </label>
      </div>
    </article>
  );
}
