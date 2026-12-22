import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchProductById } from '../api/client.js';

const STORAGE_KEY = 'kilo_compare_ids';
const MAX_COMPARE = 4;

const CompareContext = createContext(null);

function readStoredIds() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

export function CompareProvider({ children }) {
  const [selectedIds, setSelectedIds] = useState(readStoredIds);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [trayExpanded, setTrayExpanded] = useState(true);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedIds));
    } catch {
      // Ignore storage errors in restricted browsers
    }
  }, [selectedIds]);

  useEffect(() => {
    let active = true;
    if (selectedIds.length === 0) {
      setProducts([]);
      setError('');
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError('');

    // Fetch live product records via GET /api/products/:id as specified in specs.md
    Promise.all(
      selectedIds.map((id) =>
        fetchProductById(id)
          .then((res) => res.product)
          .catch(() => null)
      )
    )
      .then((results) => {
        if (!active) return;
        const valid = results.filter(Boolean);
        setProducts(valid);
        const validIds = valid.map((p) => p._id);
        if (validIds.length !== selectedIds.length) {
          setSelectedIds(validIds);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Could not load compared products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedIds]);

  const toggleProduct = useCallback((id) => {
    setNotice('');
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= MAX_COMPARE) {
        setNotice(`Compare tray holds up to ${MAX_COMPARE} products. Remove one to add another.`);
        return prev;
      }
      setTrayExpanded(true);
      return [...prev, id];
    });
  }, []);

  const removeProduct = useCallback((id) => {
    setNotice('');
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const clearCompare = useCallback(() => {
    setNotice('');
    setSelectedIds([]);
    setProducts([]);
  }, []);

  const isSelected = useCallback((id) => selectedIds.includes(id), [selectedIds]);

  return (
    <CompareContext.Provider
      value={{
        selectedIds,
        products,
        loading,
        error,
        notice,
        trayExpanded,
        setTrayExpanded,
        toggleProduct,
        removeProduct,
        clearCompare,
        isSelected,
        maxCompare: MAX_COMPARE,
      }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
