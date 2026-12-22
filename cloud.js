"use strict";

// ShopWeb Cloud API client. Load this file FIRST (before index.js and auth.js).
// Single place for the API address, the session token, timeouts and 401/402 handling.
(function () {
    // Set window.SHOPWEB_API_URL before this script to point at another server.
    const API_BASE_URL = (window.SHOPWEB_API_URL || "https://api.shopweb.co.ke").replace(/\/+$/, "");
    const TOKEN_KEY = "shopWebAccessToken";
    const TIMEOUT_MS = 45000;          // Render free instances can take ~30-50 s to wake up
    const SLOW_AFTER_MS = 6000;

    const getToken = () => sessionStorage.getItem(TOKEN_KEY);
    const setToken = token => token ? sessionStorage.setItem(TOKEN_KEY, token) : sessionStorage.removeItem(TOKEN_KEY);
    const emit = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    let slowCount = 0;

    async function once(path, options, auth) {
        const headers = { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) };
        const token = getToken();
        if (auth && token) headers.Authorization = `Bearer ${token}`;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        let slowFired = false;
        const slow = setTimeout(() => { slowFired = true; slowCount++; emit("shopweb:slow", true); }, SLOW_AFTER_MS);
        try {
            return await fetch(`${API_BASE_URL}${path}`, { ...options, headers, signal: controller.signal });
        } finally {
            clearTimeout(timer);
            clearTimeout(slow);
            if (slowFired) {
                slowCount = Math.max(0, slowCount - 1);
                if (slowCount === 0) emit("shopweb:slow", false);
            }
        }
    }

    async function request(path, options = {}, settings = {}) {
        const { auth = true, withHeaders = false } = settings;
        const method = (options.method || "GET").toUpperCase();
        let response;
        try {
            try {
                response = await once(path, options, auth);
            } catch (networkError) {
                if (method !== "GET") throw networkError;
                await sleep(1500);                 // one quiet retry for reads only
                response = await once(path, options, auth);
            }
        } catch (error) {
            const failure = new Error(error.name === "AbortError"
                ? "The server took too long to answer. Please try again."
                : "Could not reach ShopWeb. Check your internet connection and try again.");
            failure.status = 0;
            failure.network = true;
            throw failure;
        }

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const failure = new Error(data.error || data.message || `Request failed (${response.status}).`);
            failure.status = response.status;
            failure.code = data.code;
            failure.data = data;
            if (auth && response.status === 401) emit("shopweb:unauthorized", failure);
            if (auth && response.status === 402 && data.code === "SUBSCRIPTION_REQUIRED") emit("shopweb:subscription-required", failure);
            throw failure;
        }
        return withHeaders ? { data, headers: response.headers } : data;
    }

    const send = (method, body) => ({ method, body: JSON.stringify(body || {}) });
    const id = value => encodeURIComponent(value);
    const query = params => {
        const search = new URLSearchParams();
        Object.entries(params || {}).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== "") search.set(key, value); });
        const text = search.toString();
        return text ? `?${text}` : "";
    };

    const api = {
        baseUrl: API_BASE_URL,
        getToken, setToken, request,

        // auth (no automatic sign-out on 401: a wrong password is not an expired session)
        login: body => request("/api/auth/login", send("POST", body), { auth: false }),
        register: body => request("/api/auth/register", send("POST", body), { auth: false }),
        forgotPassword: body => request("/api/auth/forgot-password", send("POST", body), { auth: false }),
        resetPassword: body => request("/api/auth/reset-password", send("POST", body), { auth: false }),
        logout: () => request("/api/auth/logout", send("POST", {})),
        changePassword: body => request("/api/auth/change-password", send("POST", body)),
        me: () => request("/api/me"),
        publicConfig: () => request("/api/config", {}, { auth: false }),

        // subscription
        subscription: () => request("/api/subscription"),
        checkout: body => request("/api/subscription/checkout", send("POST", body)),
        subscriptionPayment: paymentId => request(`/api/subscription/payments/${id(paymentId)}`),

        // catalogue and stock
        products: () => request("/api/products"),
        createProduct: body => request("/api/products", send("POST", body)),
        updateProduct: (productId, body) => request(`/api/products/${id(productId)}`, send("PATCH", body)),
        archiveProduct: productId => request(`/api/products/${id(productId)}`, { method: "DELETE" }),
        movements: (params) => request(`/api/inventory/movements${query(params)}`),
        restock: body => request("/api/inventory/restock", send("POST", body)),
        adjustStock: body => request("/api/inventory/adjust", send("POST", body)),

        // sales
        sales: async params => {
            const { data, headers } = await request(`/api/sales${query(params)}`, {}, { withHeaders: true });
            data.total = Number(headers.get("X-Total-Count") || data.length);
            return data;
        },
        createSale: body => request("/api/sales", send("POST", body)),
        collectPayment: (saleId, body) => request(`/api/sales/${id(saleId)}/payments`, send("POST", body)),
        voidSale: (saleId, body) => request(`/api/sales/${id(saleId)}/void`, send("POST", body)),
        receivables: () => request("/api/receivables"),

        // people and money
        customers: () => request("/api/customers"),
        createCustomer: body => request("/api/customers", send("POST", body)),
        deleteCustomer: customerId => request(`/api/customers/${id(customerId)}`, { method: "DELETE" }),
        employees: () => request("/api/employees"),
        createEmployee: body => request("/api/employees", send("POST", body)),
        archiveEmployee: employeeId => request(`/api/employees/${id(employeeId)}`, { method: "DELETE" }),
        expenses: params => request(`/api/expenses${query(params)}`),
        createExpense: body => request("/api/expenses", send("POST", body)),
        deleteExpense: expenseId => request(`/api/expenses/${id(expenseId)}`, { method: "DELETE" }),

        // settings and reports
        settings: () => request("/api/settings"),
        updateSettings: body => request("/api/settings", send("PUT", body)),
        dashboard: () => request("/api/reports/dashboard"),
        summary: params => request(`/api/reports/summary${query(params)}`),
        productIntelligence: () => request("/api/reports/product-intelligence"),

        // assistant
        ask: (question, context) => request("/api/assistant/ask", send("POST", { question, context }))
    };

    window.ShopWebCloud = Object.freeze(api);
})();
