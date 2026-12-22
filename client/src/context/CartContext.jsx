import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchCart, saveCart } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const CartContext = createContext(null);

const EMPTY_CART = { items: [], itemCount: 0, subtotal: 0 };

export function CartProvider({ children }) {
  const { isAuthenticated, token } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated || !token) {
      setCart(EMPTY_CART);
      setError('');
      return EMPTY_CART;
    }

    setLoading(true);
    setError('');
    try {
      const data = await fetchCart();
      setCart(data);
      return data;
    } catch (err) {
      setError(err.message || 'Unable to load your cart.');
      return EMPTY_CART;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    if (isAuthenticated && token) {
      refreshCart();
    } else {
      // Clear local UI state on logout; server cart stays saved in MongoDB
      setCart(EMPTY_CART);
      setError('');
      setLoading(false);
    }
  }, [isAuthenticated, token, refreshCart]);

  const persistItems = useCallback(async (nextItems) => {
    setSyncing(true);
    setError('');
    try {
      const updated = await saveCart(nextItems);
      setCart(updated);
      return updated;
    } catch (err) {
      setError(err.message || 'Could not update your cart.');
      throw err;
    } finally {
      setSyncing(false);
    }
  }, []);

  const addItem = useCallback(
    async (productId, quantity = 1) => {
      if (!isAuthenticated) {
        const err = new Error('Please log in to add items to your cart.');
        err.needsAuth = true;
        throw err;
      }
      const nextMap = new Map(cart.items.map((i) => [i.productId, i.quantity]));
      nextMap.set(productId, (nextMap.get(productId) || 0) + quantity);
      const nextItems = [...nextMap.entries()].map(([id, qty]) => ({
        productId: id,
        quantity: qty,
      }));
      return persistItems(nextItems);
    },
    [isAuthenticated, cart.items, persistItems]
  );

  const updateQuantity = useCallback(
    async (productId, quantity) => {
      if (quantity <= 0) {
        const nextItems = cart.items
          .filter((i) => i.productId !== productId)
          .map((i) => ({ productId: i.productId, quantity: i.quantity }));
        return persistItems(nextItems);
      }
      const nextItems = cart.items.map((i) => ({
        productId: i.productId,
        quantity: i.productId === productId ? quantity : i.quantity,
      }));
      return persistItems(nextItems);
    },
    [cart.items, persistItems]
  );

  const removeItem = useCallback(
    async (productId) => {
      const nextItems = cart.items
        .filter((i) => i.productId !== productId)
        .map((i) => ({ productId: i.productId, quantity: i.quantity }));
      return persistItems(nextItems);
    },
    [cart.items, persistItems]
  );

  const clearCart = useCallback(async () => persistItems([]), [persistItems]);

  return (
    <CartContext.Provider
      value={{
        ...cart,
        loading,
        syncing,
        error,
        setError,
        refreshCart,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
