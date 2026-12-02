/* ShopWeb cloud API client.
   Configure window.SHOPWEB_API_BASE and window.SHOPWEB_TOKEN_KEY before this file.
   Default token lookup checks common keys and can be overridden by window.SHOPWEB_GET_TOKEN.
*/
(() => {
  'use strict';
   const API_BASE = String(window.SHOPWEB_API_BASE || 'https://shopweb-api-biut.onrender.com').replace(/\/$/, '');
  const TOKEN_KEYS = window.SHOPWEB_TOKEN_KEY
    ? [window.SHOPWEB_TOKEN_KEY]
    : ['shopWebAccessToken', 'shopweb_access_token', 'accessToken', 'access_token', 'token'];

  function getToken() {
    if (typeof window.SHOPWEB_GET_TOKEN === 'function') return window.SHOPWEB_GET_TOKEN();
    for (const key of TOKEN_KEYS) {
      const value = localStorage.getItem(key);
      if (value) {
        try {
          const parsed = JSON.parse(value);
          if (typeof parsed === 'string') return parsed;
          if (parsed && typeof parsed === 'object') {
            return parsed.accessToken || parsed.access_token || parsed.token || null;
          }
        } catch (_) { return value; }
      }
    }
    return null;
  }

  async function request(path, options = {}) {
    const token = getToken();
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, { ...options, headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body) });
    } catch (error) {
      throw new Error('Could not reach ShopWeb cloud server. Check your connection and try again.');
    }

    const type = response.headers.get('content-type') || '';
    const payload = type.includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      const message = payload?.error || payload?.message || `Request failed (${response.status})`;
      const error = new Error(message);
      error.status = response.status;
      if (response.status === 401) error.code = 'AUTH_REQUIRED';
      if (response.status === 402) error.code = 'SUBSCRIPTION_REQUIRED';
      throw error;
    }
    return payload;
  }

  const api = {
    baseUrl: API_BASE,
    getToken,
    request,
    health: () => request('/api/health'),
    register: data => request('/api/auth/register', { method: 'POST', body: data }),
    login: data => request('/api/auth/login', { method: 'POST', body: data }),
    me: () => request('/api/me'),
    subscription: () => request('/api/subscription'),
    products: () => request('/api/products'),
    createProduct: data => request('/api/products', { method: 'POST', body: data }),
    updateProduct: (id, data) => request(`/api/products/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
    archiveProduct: id => request(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    sales: () => request('/api/sales'),
    sale: id => request(`/api/sales/${encodeURIComponent(id)}`),
    createSale: data => request('/api/sales', { method: 'POST', body: data }),
    collectPayment: (id, data) => request(`/api/sales/${encodeURIComponent(id)}/payments`, { method: 'POST', body: data }),
    customers: () => request('/api/customers'),
    createCustomer: data => request('/api/customers', { method: 'POST', body: data }),
    deleteCustomer: id => request(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    employees: () => request('/api/employees'),
    createEmployee: data => request('/api/employees', { method: 'POST', body: data }),
    archiveEmployee: id => request(`/api/employees/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    movements: () => request('/api/inventory/movements'),
    restock: data => request('/api/inventory/restock', { method: 'POST', body: data }),
    expenses: () => request('/api/expenses'),
    createExpense: data => request('/api/expenses', { method: 'POST', body: data }),
    deleteExpense: id => request(`/api/expenses/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    settings: () => request('/api/settings'),
    updateSettings: data => request('/api/settings', { method: 'PUT', body: data }),
    report: (start, end) => request(`/api/reports/summary?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`)
  };

  window.ShopWebCloud = Object.freeze(api);
})();
