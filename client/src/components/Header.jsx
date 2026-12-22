import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useCart } from '../context/CartContext.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { useWishlist } from '../context/WishlistContext.jsx';

export default function Header() {
  const { selectedIds } = useCompare();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const { productIds: wishlistIds } = useWishlist();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="site-header">
      <div className="container">
        <div className="header-inner">
          <div className="header-left">
            <Link to="/" className="brand-mark" aria-label="KILO Home">
              <span className="brand-box" aria-hidden="true">K</span>
              <span>
                KILO<span className="brand-dot">.</span>
              </span>
            </Link>

            <nav className="header-nav" aria-label="Main navigation">
              <NavLink
                to="/"
                end
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Catalog
              </NavLink>
              <NavLink
                to="/compare"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Compare ({selectedIds.length})
              </NavLink>
              <NavLink
                to="/assistant"
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                Assistant
              </NavLink>
              {isAuthenticated && (
                <NavLink
                  to="/orders"
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  Orders
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                >
                  Admin
                </NavLink>
              )}
            </nav>
          </div>

          <div className="header-actions">
            <Link to="/wishlist" className="btn btn-subtle btn-sm hide-xs">
              Wishlist ({wishlistIds.length})
            </Link>
            {isAuthenticated ? (
              <>
                <span className="user-chip" title={user.email}>
                  {user.name}
                </span>
                <button type="button" className="btn btn-subtle btn-sm" onClick={handleLogout}>
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="btn btn-subtle btn-sm">
                  Log in
                </Link>
                <Link to="/register" className="btn btn-subtle btn-sm hide-xs">
                  Sign up
                </Link>
              </>
            )}

            <Link to="/cart" className="btn btn-primary btn-sm">
              Cart ({itemCount})
            </Link>
          </div>
        </div>

        <nav className="mobile-nav" aria-label="Mobile navigation">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Catalog
          </NavLink>
          <NavLink
            to="/compare"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Compare ({selectedIds.length})
          </NavLink>
          <NavLink
            to="/assistant"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Assistant
          </NavLink>
          <NavLink
            to="/wishlist"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Wishlist ({wishlistIds.length})
          </NavLink>
          <NavLink
            to="/cart"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            Cart ({itemCount})
          </NavLink>
          {isAuthenticated && (
            <NavLink
              to="/orders"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              Orders
            </NavLink>
          )}
          {isAdmin && (
            <NavLink
              to="/admin"
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              Admin
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
