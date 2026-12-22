export function formatINR(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function getCompareRows(products) {
  if (!products || products.length === 0) return [];

  const baseRows = [
    { key: '__brand', label: 'Brand', get: (p) => p.brand || '—' },
    { key: '__category', label: 'Category', get: (p) => p.category || '—' },
    { key: '__price', label: 'Price', get: (p) => formatINR(p.price) },
    {
      key: '__stock',
      label: 'Stock',
      get: (p) => (p.stock > 0 ? `${p.stock} available` : 'Out of stock'),
    },
  ];

  const specKeys = [];
  for (const product of products) {
    const specs = product.specs || {};
    for (const k of Object.keys(specs)) {
      if (!specKeys.includes(k)) {
        specKeys.push(k);
      }
    }
  }

  const specRows = specKeys.map((k) => ({
    key: `spec:${k}`,
    label: k,
    get: (p) => (p.specs && p.specs[k] ? String(p.specs[k]) : '—'),
  }));

  return [...baseRows, ...specRows].map((row) => {
    const values = products.map((p) => row.get(p));
    const differs = products.length > 1 && new Set(values).size > 1;
    return { ...row, values, differs };
  });
}
