"use strict";

// ShopWeb Cloud API client. Load this file before index.js.
(function () {
    const API_BASE_URL = "https://shopweb-api-biut.onrender.com";
    const TOKEN_KEY = "shopWebAccessToken";

    function getToken() {
        return sessionStorage.getItem(TOKEN_KEY);
    }

    async function request(path, options = {}) {
        const token = getToken();
        const headers = {
            "Content-Type": "application/json",
            ...(options.headers || {})
        };

        if (token) headers.Authorization = `Bearer ${token}`;

        const response = await fetch(`${API_BASE_URL}${path}`, {
            ...options,
            headers
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(
                data.error || data.message || `Request failed (${response.status}).`
            );
            error.status = response.status;
            error.code = data.code;
            throw error;
        }
        return data;
    }

    function json(method, body) {
        return {
            method,
            body: JSON.stringify(body || {})
        };
    }

    const api = {
        getToken,
        request,

        products: () => request("/api/products"),
        createProduct: payload => request("/api/products", json("POST", payload)),
        updateProduct: (id, payload) => request(`/api/products/${encodeURIComponent(id)}`, json("PATCH", payload)),
        archiveProduct: id => request(`/api/products/${encodeURIComponent(id)}`, { method: "DELETE" }),

        sales: () => request("/api/sales"),
        createSale: payload => request("/api/sales", json("POST", payload)),
        collectPayment: (saleId, payload) => request(`/api/sales/${encodeURIComponent(saleId)}/payments`, json("POST", payload)),

        customers: () => request("/api/customers"),
        createCustomer: payload => request("/api/customers", json("POST", payload)),
        deleteCustomer: id => request(`/api/customers/${encodeURIComponent(id)}`, { method: "DELETE" }),

        employees: () => request("/api/employees"),
        createEmployee: payload => request("/api/employees", json("POST", payload)),
        archiveEmployee: id => request(`/api/employees/${encodeURIComponent(id)}`, { method: "DELETE" }),

        expenses: () => request("/api/expenses"),
        createExpense: payload => request("/api/expenses", json("POST", payload)),
        deleteExpense: id => request(`/api/expenses/${encodeURIComponent(id)}`, { method: "DELETE" }),

        movements: () => request("/api/inventory/movements"),
        restock: payload => request("/api/inventory/restock", json("POST", payload)),

        settings: () => request("/api/settings"),
        updateSettings: payload => request("/api/settings", json("PUT", payload)),

        productIntelligence: () => request("/api/reports/product-intelligence")
    };

    window.ShopWebCloud = Object.freeze(api);
})();
