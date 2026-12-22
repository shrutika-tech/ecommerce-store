const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const TOKEN_KEY = 'kilo_auth_token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function apiFetch(path, options = {}) {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    let message = data?.error || `Request failed with status ${res.status}`;
    if (!data && (res.status === 500 || res.status === 502 || res.status === 504)) {
      message =
        'Cannot reach the backend API on http://localhost:5000. Start it in a PowerShell terminal inside the server folder: npm run dev';
    }
    const err = new Error(message);
    err.status = res.status;
    err.details = data?.details;
    throw err;
  }

  return data;
}

export function fetchProducts(params = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      search.set(key, String(value).trim());
    }
  });
  const qs = search.toString();
  return apiFetch(`/products${qs ? `?${qs}` : ''}`);
}

export function fetchProductById(id) {
  return apiFetch(`/products/${encodeURIComponent(id)}`);
}

export function registerUser(payload) {
  return apiFetch('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: '',
  });
}

export function loginUser(payload) {
  return apiFetch('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: '',
  });
}

export function fetchMe(token) {
  return apiFetch('/auth/me', { token });
}

export function logoutUser() {
  return apiFetch('/auth/logout', { method: 'POST' }).catch(() => ({ ok: true }));
}

export function fetchCart() {
  return apiFetch('/cart');
}

export function saveCart(items) {
  return apiFetch('/cart', {
    method: 'PUT',
    body: JSON.stringify({ items }),
  });
}

export function fetchOrderConfig() {
  return apiFetch('/orders/config');
}

export function createOrder(address) {
  return apiFetch('/orders', {
    method: 'POST',
    body: JSON.stringify({ address }),
  });
}

export function verifyOrderPayment(payload) {
  return apiFetch('/orders/verify', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchOrders() {
  return apiFetch('/orders');
}

export function fetchOrderById(id) {
  return apiFetch(`/orders/${encodeURIComponent(id)}`);
}

export function fetchAssistantConfig() {
  return apiFetch('/assistant/config');
}

export function askAssistant({ message, productId }) {
  return apiFetch('/assistant', {
    method: 'POST',
    body: JSON.stringify({ message, productId }),
  });
}

export function createProduct(payload) {
  return apiFetch('/products', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateProduct(id, payload) {
  return apiFetch(`/products/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteProduct(id) {
  return apiFetch(`/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchAdminOrders(status = '') {
  const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return apiFetch(`/admin/orders${qs}`);
}

export function updateAdminOrderStatus(orderId, status) {
  return apiFetch(`/admin/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function fetchProductReviews(productId) {
  return apiFetch(`/products/${encodeURIComponent(productId)}/reviews`);
}

export function postProductReview(productId, payload) {
  return apiFetch(`/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchWishlist() {
  return apiFetch('/wishlist');
}

export function saveWishlist(productIds) {
  return apiFetch('/wishlist', {
    method: 'PUT',
    body: JSON.stringify({ productIds }),
  });
}
