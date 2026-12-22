import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  fetchProductById,
  fetchProductReviews,
  postProductReview,
} from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { useWishlist } from '../context/WishlistContext.jsx';
import StateNotice from '../components/StateNotice.jsx';
import { formatINR } from '../utils/format.js';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const { isSelected, toggleProduct } = useCompare();
  const { isSaved, toggleSaved } = useWishlist();
  const { addItem } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [cartMsg, setCartMsg] = useState({ type: '', text: '' });

  const [reviewState, setReviewState] = useState({
    reviews: [],
    count: 0,
    averageRating: null,
    loading: true,
  });
  const [ratingInput, setRatingInput] = useState('5');
  const [commentInput, setCommentInput] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewMsg, setReviewMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setQuantity(1);
    setCartMsg({ type: '', text: '' });
    setReviewMsg({ type: '', text: '' });

    Promise.all([
      fetchProductById(id),
      fetchProductReviews(id).catch(() => ({ reviews: [], count: 0, averageRating: null })),
    ])
      .then(([prodRes, revRes]) => {
        if (!active) return;
        setProduct(prodRes.product);
        setReviewState({
          reviews: revRes.reviews || [],
          count: revRes.count || 0,
          averageRating: revRes.averageRating ?? null,
          loading: false,
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Product could not be loaded.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  async function handleAddToCart() {
    setCartMsg({ type: '', text: '' });
    setAdding(true);
    try {
      await addItem(product._id, quantity);
      setCartMsg({ type: 'info', text: `Added ${quantity} unit(s) to your cart.` });
    } catch (err) {
      if (err.needsAuth) {
        navigate('/login', {
          state: {
            from: location.pathname,
            notice: `Log in to add "${product.name}" to your cart.`,
          },
        });
        return;
      }
      setCartMsg({ type: 'error', text: err.message || 'Could not add item to cart.' });
    } finally {
      setAdding(false);
    }
  }

  async function handleWishlistToggle() {
    try {
      await toggleSaved(product._id);
    } catch (err) {
      if (err.needsAuth) {
        navigate('/login', {
          state: {
            from: location.pathname,
            notice: `Log in to save "${product.name}" to your wishlist.`,
          },
        });
      }
    }
  }

  async function handleSubmitReview(e) {
    e.preventDefault();
    if (!isAuthenticated) {
      navigate('/login', {
        state: { from: location.pathname, notice: 'Log in to post a review.' },
      });
      return;
    }

    setReviewSubmitting(true);
    setReviewMsg({ type: '', text: '' });
    try {
      await postProductReview(product._id, {
        rating: Number.parseInt(ratingInput, 10),
        comment: commentInput.trim(),
      });
      const updated = await fetchProductReviews(product._id);
      setReviewState({
        reviews: updated.reviews || [],
        count: updated.count || 0,
        averageRating: updated.averageRating ?? null,
        loading: false,
      });
      setCommentInput('');
      setReviewMsg({ type: 'info', text: 'Your review has been posted.' });
    } catch (err) {
      setReviewMsg({ type: 'error', text: err.message || 'Could not submit review.' });
    } finally {
      setReviewSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Loading product details..."
          description="Fetching current stock and technical specifications from the server."
        />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          variant="error"
          title="Product not found"
          description={error || 'This product may have been removed.'}
          action={
            <Link to="/" className="btn btn-primary">
              Back to catalog
            </Link>
          }
        />
      </div>
    );
  }

  const inStock = product.stock > 0;
  const comparing = isSelected(product._id);
  const saved = isSaved(product._id);
  const specEntries = Object.entries(product.specs || {});
  const maxSelectable = Math.min(20, Math.max(1, product.stock));

  return (
    <>
      <div className="breadcrumb-bar">
        <div className="container breadcrumb-inner">
          <Link to="/">Catalog</Link>
          <span>/</span>
          <Link to={`/?category=${encodeURIComponent(product.category)}`}>
            {product.category}
          </Link>
          <span>/</span>
          <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{product.name}</span>
        </div>
      </div>

      <section className="container" style={{ paddingInline: 0 }}>
        <div className="detail-split">
          <div className="detail-media">
            <img src={product.imageUrl} alt={product.name} width="480" height="360" />
            <p className="detail-photo-credit mono">{product.imageSource}</p>
          </div>

          <div className="detail-info">
            <div className="detail-top-meta">
              <span className="detail-brand">
                {product.brand} &middot; {product.category}
              </span>
              <span className={`stock-badge${inStock ? '' : ' out'}`}>
                {inStock ? `In stock: ${product.stock} units` : 'Out of stock'}
              </span>
            </div>

            <h1 className="detail-title">{product.name}</h1>

            <div className="detail-price-wrap">
              <span className="detail-price">{formatINR(product.price)}</span>
              <span className="detail-price-note">
                Server-verified price &middot; Taxes included
              </span>
            </div>

            <p className="detail-desc">{product.description}</p>

            <div className="detail-actions">
              {inStock && (
                <div className="qty-stepper qty-stepper-lg">
                  <button
                    type="button"
                    aria-label="Decrease quantity"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  >
                    &minus;
                  </button>
                  <span className="mono">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase quantity"
                    disabled={quantity >= maxSelectable}
                    onClick={() => setQuantity((q) => Math.min(maxSelectable, q + 1))}
                  >
                    +
                  </button>
                </div>
              )}

              <button
                type="button"
                className="btn btn-primary btn-lg"
                style={{ flex: '1 1 160px' }}
                disabled={!inStock || adding}
                onClick={handleAddToCart}
              >
                {adding ? 'Adding...' : inStock ? 'Add to cart' : 'Out of stock'}
              </button>

              <button
                type="button"
                className={`btn btn-lg${saved ? ' btn-yellow' : ''}`}
                onClick={handleWishlistToggle}
              >
                {saved ? 'Saved' : 'Save'}
              </button>
            </div>

            {cartMsg.text && (
              <div
                className={`inline-banner ${cartMsg.type === 'error' ? 'error' : 'info'}`}
                role={cartMsg.type === 'error' ? 'alert' : 'status'}
                style={{ marginBottom: '12px' }}
              >
                {cartMsg.text}{' '}
                {cartMsg.type === 'info' && (
                  <Link to="/cart" style={{ fontWeight: 700, color: 'var(--ultra)', marginLeft: '6px' }}>
                    View cart
                  </Link>
                )}
              </div>
            )}

            <div className="detail-actions">
              <button
                type="button"
                className={`btn ${comparing ? 'btn-yellow' : ''}`}
                onClick={() => toggleProduct(product._id)}
              >
                {comparing ? 'Remove from compare' : '+ Add to compare tray'}
              </button>
              <Link to="/compare" className="btn btn-subtle">
                Open compare view
              </Link>
              <Link
                to={`/assistant?productId=${encodeURIComponent(product._id)}&q=${encodeURIComponent(`Tell me about ${product.name}`)}`}
                className="btn btn-subtle"
              >
                Ask assistant about this model
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="spec-section">
        <div className="container">
          <h2 className="section-heading">Technical specifications</h2>
          <div className="spec-grid">
            {specEntries.map(([label, value]) => (
              <div className="spec-cell" key={label}>
                <span className="spec-cell-label">{label}</span>
                <span className="spec-cell-val">{String(value)}</span>
              </div>
            ))}
          </div>

          {product.tags && product.tags.length > 0 && (
            <div className="tag-row" aria-label="Search tags">
              {product.tags.map((tag) => (
                <Link
                  key={tag}
                  to={`/?q=${encodeURIComponent(tag)}`}
                  className="tag-chip"
                  style={{ textDecoration: 'none' }}
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="spec-section" style={{ borderBottom: 0 }}>
        <div className="container">
          <div className="reviews-head">
            <h2 className="section-heading" style={{ margin: 0 }}>
              Reviews ({reviewState.count})
              {reviewState.averageRating !== null && (
                <span className="mono reviews-avg">{reviewState.averageRating} / 5 avg</span>
              )}
            </h2>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Seeded reviews are labelled as sample data
            </span>
          </div>

          {reviewState.reviews.length === 0 ? (
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '18px' }}>
              No reviews yet for this product.
            </p>
          ) : (
            <div className="reviews-list">
              {reviewState.reviews.map((review) => (
                <article key={review._id} className="review-card">
                  <div className="review-card-head">
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                      <strong>{review.authorName}</strong>
                      <span className="mono" style={{ fontWeight: 700 }}>
                        {review.rating} / 5
                      </span>
                      {review.isSample && (
                        <span className="sample-data-badge">Sample data</span>
                      )}
                    </div>
                    <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {review.isSample
                        ? 'Seeded entry'
                        : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(
                            new Date(review.createdAt)
                          )}
                    </span>
                  </div>
                  <p className="review-comment">{review.comment}</p>
                </article>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmitReview} className="review-form-box">
            <p className="review-form-title">Write a review</p>
            {reviewMsg.text && (
              <div
                className={`inline-banner ${reviewMsg.type === 'error' ? 'error' : 'info'}`}
                role={reviewMsg.type === 'error' ? 'alert' : 'status'}
              >
                {reviewMsg.text}
              </div>
            )}
            <div className="review-form-grid">
              <select
                value={ratingInput}
                onChange={(e) => setRatingInput(e.target.value)}
                aria-label="Rating out of 5"
              >
                <option value="5">Rating: 5 / 5</option>
                <option value="4">Rating: 4 / 5</option>
                <option value="3">Rating: 3 / 5</option>
                <option value="2">Rating: 2 / 5</option>
                <option value="1">Rating: 1 / 5</option>
              </select>
              <input
                type="text"
                required
                minLength={5}
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder={
                  isAuthenticated
                    ? 'Share concrete notes on build, battery, or screen...'
                    : 'Log in to write a review...'
                }
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={reviewSubmitting}
              >
                {reviewSubmitting ? 'Posting...' : 'Post review'}
              </button>
            </div>
          </form>
        </div>
      </section>
    </>
  );
}
