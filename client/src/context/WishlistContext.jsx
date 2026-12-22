import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchWishlist, saveWishlist } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { isAuthenticated, token } = useAuth();
  const [productIds, setProductIds] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const refreshWishlist = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setProductIds([]);
      setProducts([]);
      setError('');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await fetchWishlist();
      setProductIds(data.productIds || []);
      setProducts(data.products || []);
    } catch (err) {
      setError(err.message || 'Could not load wishlist.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  const toggleSaved = useCallback(
    async (productId) => {
      if (!isAuthenticated) {
        const err = new Error('Please log in to save products to your wishlist.');
        err.needsAuth = true;
        throw err;
      }
      const nextIds = productIds.includes(productId)
        ? productIds.filter((id) => id !== productId)
        : [...productIds, productId];

      setSyncing(true);
      setError('');
      try {
        const data = await saveWishlist(nextIds);
        setProductIds(data.productIds || []);
        setProducts(data.products || []);
        return data;
      } catch (err) {
        setError(err.message || 'Could not update wishlist.');
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [isAuthenticated, productIds]
  );

  const isSaved = useCallback((id) => productIds.includes(id), [productIds]);

  return (
    <WishlistContext.Provider
      value={{
        productIds,
        products,
        loading,
        syncing,
        error,
        isSaved,
        toggleSaved,
        refreshWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
}
