import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useWishlist } from '../context/WishlistContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import StateNotice from '../components/StateNotice.jsx';

export default function WishlistPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const { products, loading, error } = useWishlist();

  if (authLoading) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice title="Checking session..." />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="container" style={{ paddingBlock: '36px' }}>
        <StateNotice
          title="Log in to view your wishlist"
          description="Save electronics you are comparing or planning to buy later."
          action={
            <Link to="/login" state={{ from: '/wishlist' }} className="btn btn-primary">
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
            Saved products
          </p>
          <h1 className="display-font" style={{ margin: 0, fontSize: '28px', fontWeight: 800 }}>
            Wishlist ({products.length})
          </h1>
        </div>
        <Link to="/" className="btn btn-subtle">
          Browse catalog
        </Link>
      </div>

      {error && (
        <div className="inline-banner error" role="alert">
          {error}
        </div>
      )}

      {loading && <StateNotice title="Loading wishlist..." />}

      {!loading && products.length === 0 && (
        <StateNotice
          title="No saved products yet"
          description="Click Save on any product card or detail page to keep it here."
          action={
            <Link to="/" className="btn btn-primary">
              Explore catalog
            </Link>
          }
        />
      )}

      {!loading && products.length > 0 && (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}
