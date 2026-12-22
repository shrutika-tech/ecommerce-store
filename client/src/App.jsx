import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import CompareTray from './components/CompareTray.jsx';
import HomePage from './pages/HomePage.jsx';
import ProductDetailPage from './pages/ProductDetailPage.jsx';
import ComparePage from './pages/ComparePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import CartPage from './pages/CartPage.jsx';
import CheckoutPage from './pages/CheckoutPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import AssistantPage from './pages/AssistantPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import WishlistPage from './pages/WishlistPage.jsx';
import StateNotice from './components/StateNotice.jsx';

export default function App() {
  const location = useLocation();
  const hideTray =
    location.pathname === '/compare' ||
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/cart' ||
    location.pathname === '/checkout' ||
    location.pathname === '/orders' ||
    location.pathname === '/admin';

  return (
    <div className="app-shell">
      <Header />
      <main className="app-main">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products/:id" element={<ProductDetailPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route
            path="*"
            element={
              <div className="container" style={{ paddingBlock: '48px' }}>
                <StateNotice
                  title="Page not found"
                  description="That URL does not exist in this store."
                  action={
                    <Link to="/" className="btn btn-primary">
                      Return to catalog
                    </Link>
                  }
                />
              </div>
            }
          />
        </Routes>
      </main>
      {!hideTray && <CompareTray />}
      <Footer />
    </div>
  );
}
