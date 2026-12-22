/* ==========================================
   SHOPWEB MANAGEMENT SYSTEM - frontend
   Data source: ShopWeb Cloud API (cloud.js). Nothing is stored in the browser.
   Start/stop is controlled by auth.js through window.ShopWebApp.
========================================== */
"use strict";

// ==========================================
// 1. STATE AND HELPERS
// ==========================================

const $ = selector => document.querySelector(selector);

const state = {
    ready: false, session: null, explore: false, demo: false, subStatus: "",
    products: [], movements: [], sales: [], customers: [], employees: [], expenses: [],
    receivables: [], dashboard: null, allTime: null, settings: { shopName: "My Shop", shopPhone: "", shopLocation: "", currency: "KSh", displayName: "Admin" },
    report: null
};

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function money(value) {
    const currency = state.settings.currency || "KSh";
    return `${currency} ${Number(value || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function num(value) {
    return Number(value || 0).toLocaleString("en-KE", { maximumFractionDigits: 3 });
}

function sum(items, callback) {
    return items.reduce((total, item) => total + Number(callback(item) || 0), 0);
}

function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
}

function setMessage(selector, message, success = false) {
    const element = $(selector);
    if (!element) return;
    element.textContent = message;
    element.style.color = success ? "#16a34a" : "#dc2626";
}

function emptyRow(columns, message) {
    return `<tr><td colspan="${columns}">${safe(message)}</td></tr>`;
}

function dateText(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function localDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function todayISO() {
    return localDateKey(new Date());
}

function monthStartISO() {
    return `${todayISO().slice(0, 7)}-01`;
}

function randomId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

/** Stops spreadsheet programs from running cells such as =HYPERLINK(...) in exported files. */
function csvCell(value) {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}

function downloadFile(filename, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ensurePage(id) {
    let page = document.getElementById(id);
    if (!page) {
        page = document.createElement("section");
        page.id = id;
        page.className = "page";
        $("#appContent").appendChild(page);
    }
    return page;
}

/** Runs an async action while a button is disabled so a double click can never submit twice. */
async function withButton(button, action, busyLabel) {
    if (!button || button.disabled) return;
    const label = button.textContent;
    button.disabled = true;
    if (busyLabel) button.textContent = busyLabel;
    try {
        return await action();
    } finally {
        button.disabled = false;
        button.textContent = label;
    }
}

function movementLabel(type) {
    return ({
        opening_stock: "Opening stock", restock: "Purchase / Restock", sale: "Sale",
        sale_void: "Sale voided (stock returned)", adjustment: "Stock adjustment"
    })[type] || type;
}

// ---- app-level banner (load errors, retry) ----

function showAppBanner(text, retry, label = "Retry") {
    const banner = $("#appBanner");
    if (!banner) return;
    banner.innerHTML = "";
    if (!text) { banner.hidden = true; return; }
    banner.hidden = false;
    banner.append(document.createTextNode(text + " "));
    if (retry) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary-btn";
        button.textContent = label;
        button.addEventListener("click", retry);
        banner.append(button);
    }
}

let slowBannerShown = false;
window.addEventListener("shopweb:slow", event => {
    if (!state.session) return;
    if (event.detail) {
        slowBannerShown = true;
        showAppBanner("Waiting for the ShopWeb server… this can take up to a minute after a quiet period.");
    } else if (slowBannerShown) {      // always clear OUR banner when the wait ends, even if the first load is still finishing
        slowBannerShown = false;
        showAppBanner("");
    }
});

// ---- generic modal dialog (replaces prompt()) ----

function openModal({ title, intro, fields, submitLabel, onSubmit }) {
    return new Promise(resolve => {
        const root = $("#modalRoot");
        root.innerHTML = "";
        const overlay = document.createElement("div");
        overlay.className = "modal-overlay";
        const dialog = document.createElement("form");
        dialog.className = "modal panel";
        dialog.setAttribute("role", "dialog");
        dialog.setAttribute("aria-modal", "true");
        const heading = document.createElement("h2");
        heading.textContent = title;
        dialog.append(heading);
        if (intro) {
            const p = document.createElement("p");
            p.className = "muted";
            p.textContent = intro;
            dialog.append(p);
        }
        const inputs = {};
        fields.forEach(field => {
            const label = document.createElement("label");
            label.textContent = field.label;
            let input;
            if (field.type === "select") {
                input = document.createElement("select");
                field.options.forEach(option => {
                    const element = document.createElement("option");
                    element.value = option;
                    element.textContent = option;
                    input.append(element);
                });
            } else {
                input = document.createElement("input");
                input.type = field.type || "text";
                if (field.min !== undefined) input.min = field.min;
                if (field.max !== undefined) input.max = field.max;
                if (field.step !== undefined) input.step = field.step;
                if (field.maxLength) input.maxLength = field.maxLength;
            }
            input.required = !!field.required;
            if (field.value !== undefined) input.value = field.value;
            inputs[field.id] = input;
            label.append(input);
            dialog.append(label);
        });
        const message = document.createElement("p");
        message.className = "modal-message";
        message.setAttribute("aria-live", "polite");
        const buttons = document.createElement("div");
        buttons.className = "form-buttons";
        const submit = document.createElement("button");
        submit.type = "submit";
        submit.className = "primary-btn";
        submit.textContent = submitLabel || "Save";
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "secondary-btn";
        cancel.textContent = "Cancel";
        buttons.append(submit, cancel);
        dialog.append(message, buttons);
        overlay.append(dialog);
        root.append(overlay);

        const close = result => { root.innerHTML = ""; document.removeEventListener("keydown", onKey); resolve(result); };
        const onKey = event => { if (event.key === "Escape") close(false); };
        document.addEventListener("keydown", onKey);
        cancel.addEventListener("click", () => close(false));
        const first = Object.values(inputs)[0];
        if (first) setTimeout(() => first.focus(), 0);

        dialog.addEventListener("submit", async event => {
            event.preventDefault();
            const values = {};
            Object.entries(inputs).forEach(([key, input]) => { values[key] = input.value.trim(); });
            submit.disabled = true;
            message.textContent = "";
            try {
                await onSubmit(values);
                close(true);
            } catch (error) {
                message.textContent = error.message || "Something went wrong.";
                submit.disabled = false;
            }
        });
    });
}

// ==========================================
// 2. DATA LOADING
// ==========================================

const loaders = {
    products: async () => { state.products = await ShopWebCloud.products(); },
    movements: async () => { state.movements = await ShopWebCloud.movements({ limit: 500 }); },
    sales: async () => { state.sales = await ShopWebCloud.sales({ limit: 100 }); },
    customers: async () => { state.customers = await ShopWebCloud.customers(); },
    employees: async () => { state.employees = await ShopWebCloud.employees(); },
    expenses: async () => { state.expenses = await ShopWebCloud.expenses({ limit: 1000 }); },
    receivables: async () => { state.receivables = await ShopWebCloud.receivables(); },
    dashboard: async () => { state.dashboard = await ShopWebCloud.dashboard(); },
    allTime: async () => { state.allTime = await ShopWebCloud.summary({ all: 1 }); },
    settings: async () => {
        state.settings = state.demo ? { shopName: "Demo Shop (sample data)", shopPhone: "", shopLocation: "Nairobi (demo)", currency: "KSh", displayName: "Admin" } : await ShopWebCloud.settings();
    }
};

/** Loads the named collections in parallel. Returns the list of failures (empty when all succeeded). */
async function load(keys) {
    const results = await Promise.allSettled(keys.map(key => loaders[key]()));
    return results.map((result, index) => result.status === "rejected" ? { key: keys[index], error: result.reason } : null).filter(Boolean);
}

function reportLoadFailures(failures, retry) {
    const real = failures.filter(item => ![401, 402].includes(item.error.status));
    if (!real.length) return;
    showAppBanner(`Some information could not be loaded (${real[0].error.message})`, retry);
}

async function loadEverything() {
    showAppBanner("");
    const failures = await load(Object.keys(loaders));
    state.ready = failures.length === 0;
    if (slowBannerShown) { slowBannerShown = false; showAppBanner(""); }     // never leave "waiting for the server" on screen after the data arrived
    reportLoadFailures(failures, loadEverything);
    renderAll();
    if (state.ready) loadProductIntelligence();
}

/** Writes are blocked until the first full load succeeds, so nobody re-enters data that merely failed to load. */
function writesBlocked(messageSelector) {
    if (!state.explore) return false;
    const text = state.demo ? "This is a demo, so saving is switched off. Subscribe to start your own shop."
        : state.subStatus === "free_ended" ? "The free period has ended, so changes are switched off. Subscribe to continue."
        : "Your subscription has expired, so changes are switched off. Renew to continue.";
    if (messageSelector) setMessage(messageSelector, text);
    else showAppBanner(text, () => window.ShopWebAuth && window.ShopWebAuth.showSubscription(), state.demo ? "Subscribe" : "Renew");
    return true;
}

function requireReady(messageSelector) {
    if (writesBlocked(messageSelector)) return false;
    if (state.ready) return true;
    const text = "ShopWeb has not finished loading your data yet. Press Retry at the top of the page first.";
    if (messageSelector) setMessage(messageSelector, text);
    else alert(text);
    return false;
}

const pageLoads = {
    dashboard: ["dashboard", "products", "sales", "receivables", "settings"],
    pos: ["products", "customers", "sales", "receivables"],
    products: ["products"],
    inventory: ["products", "movements"],
    customers: ["customers"],
    employees: ["employees"],
    expenses: ["expenses", "allTime", "dashboard"],
    reports: ["products"],
    settings: ["settings"]
};

// ==========================================
// 3. NAVIGATION
// ==========================================

const menuBtn = $("#menuBtn");
const sideBar = $("#sideBar");

menuBtn.addEventListener("click", () => {
    sideBar.classList.toggle("hidden");
    menuBtn.setAttribute("aria-expanded", String(!sideBar.classList.contains("hidden")));
});

let currentPage = "dashboard";

function navigate(id, { refresh = true, updateHash = true } = {}) {
    if (id === "Help") renderHelpPage();
    if (id === "FinancialKnowledge" && typeof renderFinancialKnowledge === "function") renderFinancialKnowledge();
    const target = document.getElementById(id);
    if (!target || !target.classList.contains("page")) return;
    currentPage = id;
    document.querySelectorAll(".page").forEach(page => page.classList.toggle("active", page.id === id));
    document.querySelectorAll("#sideBar nav a").forEach(link => link.classList.toggle("active-link", link.getAttribute("href") === `#${id}`));
    if (updateHash) history.replaceState(null, "", `#${id}`);
    if (refresh && state.session) refreshPage(id);
    if (window.innerWidth < 750) sideBar.classList.add("hidden");
}

$("#sideBar nav").addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link) return;
    event.preventDefault();
    navigate(link.getAttribute("href").slice(1));
});

function refreshPage(id) {
    const renderers = {
        dashboard: renderDashboard,
        pos: () => { loadPOSOptions(); renderCart(); renderSalesHistory(); renderReceivables(); },
        products: () => { renderProducts(); renderProductSummary(); },
        inventory: () => { loadRestockOptions(); renderInventory(); },
        customers: renderCustomers,
        employees: renderEmployees,
        expenses: renderExpenses,
        reports: () => { if (!$("#reportStart").value && !$("#reportEnd").value && !state.report) { $("#reportStart").value = monthStartISO(); $("#reportEnd").value = todayISO(); } runReport(); loadProductIntelligence(); },
        settings: loadSettingsForm,
        Help: renderHelpPage,
        FinancialKnowledge: () => { if (typeof renderFinancialKnowledge === "function") renderFinancialKnowledge(); }
    };
    if (renderers[id]) renderers[id]();
    // refresh from the cloud in the background so a second device or a long-open tab never shows stale stock
    const keys = pageLoads[id];
    if (keys && state.ready) {
        load(keys).then(failures => { reportLoadFailures(failures, () => refreshPage(id)); if (currentPage === id && renderers[id]) renderers[id](); });
    }
}

function renderAll() {
    renderProducts(); renderProductSummary(); loadPOSOptions(); renderCart(); renderSalesHistory(); renderReceivables();
    loadRestockOptions(); renderInventory(); renderCustomers(); renderEmployees(); renderExpenses();
    renderDashboard(); loadSettingsForm(); applyDisplayName();
    $("#headerShopName").textContent = state.settings.shopName || "My Shop";
}

// ==========================================
// 4. PRODUCT MANAGEMENT
// ==========================================

const productForm = $("#productForm");

function resetProductForm() {
    productForm.reset();
    $("#productStock").readOnly = false;
    $("#productStock").title = "Opening stock for a new product";
    $("#editingProductId").value = "";
    $("#productFormTitle").textContent = "Register Product";
    setMessage("#formMessage", "");
}

$("#addProductBtn").addEventListener("click", () => {
    resetProductForm();
    productForm.classList.remove("hidden");
    productForm.scrollIntoView({ behavior: "smooth" });
});

$("#cancelProductBtn").addEventListener("click", () => { resetProductForm(); productForm.classList.add("hidden"); });

productForm.addEventListener("submit", event => {
    event.preventDefault();
    withButton(productForm.querySelector("button[type=submit]"), saveProduct, "Saving…");
});

async function saveProduct() {
    if (!requireReady("#formMessage")) return;
    const editId = $("#editingProductId").value;
    const payload = {
        name: $("#productName").value.trim(),
        category: $("#productCategory").value.trim(),
        buyingPrice: Number($("#buyingPrice").value),
        sellingPrice: Number($("#sellingPrice").value),
        quantity: Number($("#productStock").value),
        minimumStock: Number($("#minimumStock").value)
    };
    if (!payload.name || !payload.category || !(payload.buyingPrice > 0) || !(payload.sellingPrice > 0) ||
        !Number.isInteger(payload.quantity) || payload.quantity < 0 || !Number.isInteger(payload.minimumStock) || payload.minimumStock < 0) {
        return setMessage("#formMessage", "Please enter valid product details.");
    }
    try {
        if (editId) {
            const { quantity, ...changes } = payload;     // stock is changed from Inventory only
            const updated = await ShopWebCloud.updateProduct(editId, changes);
            state.products = state.products.map(p => String(p.id) === String(editId) ? updated : p);
            setMessage("#formMessage", "Product details updated.", true);
        } else {
            const created = await ShopWebCloud.createProduct(payload);
            state.products.push(created);
            state.products.sort((a, b) => a.name.localeCompare(b.name));
            setMessage("#formMessage", "Product saved.", true);
            productForm.classList.add("hidden");
            load(["movements", "dashboard"]).then(() => { renderInventory(); renderDashboard(); });
        }
        resetProductForm();
        renderProducts(); renderProductSummary(); renderDashboard(); loadPOSOptions(); loadRestockOptions(); renderInventory();
    } catch (error) {
        setMessage("#formMessage", error.message || "Could not save the product.");
    }
}

$("#searchProduct").addEventListener("input", renderProducts);

function renderProducts() {
    const body = $("#productTableBody");
    const query = $("#searchProduct").value.trim().toLowerCase();
    const products = state.products.filter(p => `${p.name} ${p.category}`.toLowerCase().includes(query));
    $("#productCountLabel").textContent = `${products.length} product(s)`;
    if (!products.length) { body.innerHTML = emptyRow(9, "No products found."); return; }
    body.innerHTML = products.map(product => {
        const unitProfit = product.sellingPrice - product.buyingPrice;
        const margin = product.sellingPrice > 0 ? unitProfit / product.sellingPrice * 100 : 0;
        const low = product.quantity <= product.minimumStock;
        return `<tr>
            <td>${safe(product.name)}</td><td>${safe(product.category)}</td>
            <td>${money(product.buyingPrice)}</td><td>${money(product.sellingPrice)}</td>
            <td class="${unitProfit < 0 ? "negative" : "positive"}">${money(unitProfit)}</td>
            <td>${margin.toFixed(2)}%</td><td>${num(product.quantity)}</td>
            <td class="${low ? "stock-low" : "stock-good"}">${low ? "Low stock" : "In stock"}</td>
            <td><button class="edit-btn" data-edit-product="${safe(product.id)}">Edit</button>
                <button class="delete-btn" data-archive-product="${safe(product.id)}">Archive</button></td></tr>`;
    }).join("");
}

$("#productTableBody").addEventListener("click", event => {
    const edit = event.target.closest("[data-edit-product]");
    const archive = event.target.closest("[data-archive-product]");
    if (edit) {
        const product = state.products.find(p => String(p.id) === edit.dataset.editProduct);
        if (!product) return;
        $("#editingProductId").value = product.id;
        $("#productName").value = product.name;
        $("#productCategory").value = product.category;
        $("#buyingPrice").value = product.buyingPrice;
        $("#sellingPrice").value = product.sellingPrice;
        $("#productStock").value = product.quantity;
        $("#productStock").readOnly = true;
        $("#productStock").title = "Stock is changed from Inventory, not from product editing";
        $("#minimumStock").value = product.minimumStock;
        $("#productFormTitle").textContent = "Edit Product Details";
        setMessage("#formMessage", "");
        productForm.classList.remove("hidden");
        productForm.scrollIntoView({ behavior: "smooth" });
    }
    if (archive) {
        if (writesBlocked()) return;
        const product = state.products.find(p => String(p.id) === archive.dataset.archiveProduct);
        if (!product || !confirm(`Archive ${product.name}? It disappears from sales and lists, but its sales history is kept.`)) return;
        withButton(archive, async () => {
            try {
                await ShopWebCloud.archiveProduct(product.id);
                state.products = state.products.filter(p => p.id !== product.id);
                cart = cart.filter(item => item.productId !== product.id);
                renderProducts(); renderProductSummary(); loadPOSOptions(); loadRestockOptions(); renderInventory(); renderCart(); renderDashboard();
            } catch (error) { alert(error.message || "Could not archive the product."); }
        });
    }
});

function renderProductSummary() {
    setText("#totalProducts", state.products.length);
    setText("#inventoryValue", money(sum(state.products, p => p.quantity * p.buyingPrice)));
    setText("#potentialProfit", money(sum(state.products, p => p.quantity * (p.sellingPrice - p.buyingPrice))));
}

// ==========================================
// 5. POINT OF SALE
// ==========================================

let cart = [];
let cartSaleNumber = null;      // one number per cart: a retry after a bad connection can never create a second sale
let lastSale = null;

const newSaleNumber = () => `SW-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
const touchCart = () => { cartSaleNumber = null; };

function loadPOSOptions() {
    const select = $("#posProduct");
    const current = select.value;
    const query = ($("#posSearch")?.value || "").trim().toLowerCase();
    select.innerHTML = '<option value="">Choose a product</option>';
    state.products.filter(p => p.quantity > 0 && (!query || `${p.name} ${p.category}`.toLowerCase().includes(query))).forEach(product => {
        const option = document.createElement("option");
        option.value = product.id;
        option.textContent = `${product.name} — ${money(product.sellingPrice)} (${num(product.quantity)} available)`;
        select.appendChild(option);
    });
    if ([...select.options].some(option => option.value === current)) select.value = current;

    const customerSelect = $("#posCustomer");
    const selected = customerSelect.value;
    customerSelect.innerHTML = '<option value="">Walk-in customer</option>';
    state.customers.forEach(customer => {
        const option = document.createElement("option");
        option.value = customer.id;
        option.textContent = customer.name;
        customerSelect.appendChild(option);
    });
    customerSelect.value = [...customerSelect.options].some(o => o.value === selected) ? selected : "";
    updatePaymentUI();
}

function updatePaymentUI() {
    const method = $("#paymentMethod").value;
    const box = $("#cashTenderBox");
    if (box) box.classList.toggle("hidden", method !== "Cash");
    updateChange();
}

function cartTotal() {
    return sum(cart, item => item.quantity * item.sellingPrice);
}

function updateChange() {
    const output = $("#cashChange");
    if (!output) return;
    const tendered = Number($("#cashTendered").value);
    const total = cartTotal();
    if (!$("#cashTendered").value || !cart.length) { output.textContent = ""; return; }
    output.textContent = tendered >= total ? `Change due: ${money(tendered - total)}` : `Short by ${money(total - tendered)}`;
    output.style.color = tendered >= total ? "#16a34a" : "#dc2626";
}

$("#posSearch")?.addEventListener("input", loadPOSOptions);
$("#cashTendered")?.addEventListener("input", updateChange);
$("#paymentMethod").addEventListener("change", () => { touchCart(); updatePaymentUI(); });
$("#posCustomer").addEventListener("change", touchCart);

$("#posProduct").addEventListener("change", () => {
    const product = state.products.find(item => String(item.id) === $("#posProduct").value);
    const info = $("#posProductInfo");
    if (!product) { info.textContent = "Select a product to see its price and available stock."; return; }
    info.innerHTML = `<strong>${safe(product.name)}</strong><br>Selling price: ${money(product.sellingPrice)}<br>Available stock: ${num(product.quantity)}`;
});

function addToCart() {
    const id = $("#posProduct").value;
    const quantity = Number($("#posQuantity").value);
    const product = state.products.find(item => String(item.id) === String(id));
    if (!product) return setMessage("#posMessage", "Please select a product.");
    if (!Number.isInteger(quantity) || quantity < 1) return setMessage("#posMessage", "Enter a valid whole-number quantity.");
    const existing = cart.find(item => item.productId === product.id);
    if (quantity + (existing ? existing.quantity : 0) > product.quantity) {
        return setMessage("#posMessage", `Not enough stock. Available: ${num(product.quantity)}.`);
    }
    if (existing) existing.quantity += quantity;
    else cart.push({ productId: product.id, name: product.name, quantity, sellingPrice: product.sellingPrice });
    touchCart();
    $("#posQuantity").value = 1;
    setMessage("#posMessage", "Product added to cart.", true);
    renderCart();
}

$("#addToCartBtn").addEventListener("click", addToCart);
$("#posQuantity").addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); addToCart(); } });

function renderCart() {
    const body = $("#cartTableBody");
    if (!cart.length) {
        body.innerHTML = emptyRow(5, "Your cart is empty.");
        setText("#cartTotal", money(0));
        updateChange();
        return;
    }
    body.innerHTML = cart.map((item, index) => `<tr>
        <td>${safe(item.name)}</td>
        <td><input class="cart-qty" type="number" min="1" step="1" value="${item.quantity}" data-cart-index="${index}" aria-label="Quantity of ${safe(item.name)}"></td>
        <td>${money(item.sellingPrice)}</td><td>${money(item.quantity * item.sellingPrice)}</td>
        <td><button class="remove-cart-btn" data-remove-cart="${index}">Remove</button></td></tr>`).join("");
    setText("#cartTotal", money(cartTotal()));
    updateChange();
}

$("#cartTableBody").addEventListener("click", event => {
    const button = event.target.closest("[data-remove-cart]");
    if (!button) return;
    cart.splice(Number(button.dataset.removeCart), 1);
    touchCart();
    renderCart();
});

$("#cartTableBody").addEventListener("change", event => {
    const input = event.target.closest(".cart-qty");
    if (!input) return;
    const item = cart[Number(input.dataset.cartIndex)];
    const product = item && state.products.find(p => p.id === item.productId);
    const quantity = Number(input.value);
    if (!item || !product) return;
    if (!Number.isInteger(quantity) || quantity < 1) setMessage("#posMessage", "Quantity must be a whole number of at least 1.");
    else if (quantity > product.quantity) setMessage("#posMessage", `Only ${num(product.quantity)} of ${product.name} available.`);
    else { item.quantity = quantity; touchCart(); setMessage("#posMessage", ""); }
    renderCart();
});

$("#clearCartBtn").addEventListener("click", () => {
    cart = [];
    touchCart();
    renderCart();
    setMessage("#posMessage", "Cart cleared.", true);
});

async function afterSaleRefresh() {
    const failures = await load(["products", "movements", "sales", "customers", "receivables", "dashboard"]);
    loadPOSOptions(); renderSalesHistory(); renderReceivables(); renderProducts(); renderProductSummary(); renderInventory(); renderCustomers(); renderDashboard();
    return failures.length === 0;
}

function onSaleSaved(sale, alreadySaved) {
    cart = [];
    cartSaleNumber = null;
    lastSale = sale;
    $("#cashTendered").value = "";
    renderCart();
    if (!state.sales.some(s => s.id === sale.id)) state.sales.unshift(sale);
    const button = $("#printReceiptBtn");
    if (button) button.classList.remove("hidden");
    setMessage("#posMessage", `${alreadySaved ? "Sale was already saved: " : "Sale "}${sale.saleNumber} completed. Revenue ${money(sale.revenue)} | gross profit ${money(sale.grossProfit)}.`, true);
    afterSaleRefresh().then(ok => { if (!ok) showAppBanner("Sale saved, but some figures could not refresh.", afterSaleRefresh); });
}

$("#checkoutBtn").addEventListener("click", () => withButton($("#checkoutBtn"), checkout, "Processing…"));

async function checkout() {
    if (!cart.length) return setMessage("#posMessage", "Your cart is empty.");
    if (!requireReady("#posMessage")) return;
    const method = $("#paymentMethod").value;
    const customerId = $("#posCustomer").value;
    if (method === "Credit" && !customerId) return setMessage("#posMessage", "Credit sales need a customer. Choose one (add them in Customers first).");
    if (method === "Cash" && $("#cashTendered").value && Number($("#cashTendered").value) < cartTotal()) {
        return setMessage("#posMessage", "The amount tendered is less than the total.");
    }
    for (const item of cart) {                      // catch stock that changed on another device before asking the server
        const product = state.products.find(p => p.id === item.productId);
        if (!product || product.quantity < item.quantity) {
            loadPOSOptions();
            return setMessage("#posMessage", `Stock changed for ${item.name}. Review your cart.`);
        }
    }
    cartSaleNumber = cartSaleNumber || newSaleNumber();
    const saleNumber = cartSaleNumber;
    setMessage("#posMessage", "Saving the sale…", true);
    try {
        const sale = await ShopWebCloud.createSale({
            saleNumber, paymentMethod: method, customerId: customerId ? Number(customerId) : null,
            items: cart.map(item => ({ productId: item.productId, quantity: item.quantity }))
        });
        onSaleSaved(sale, false);
    } catch (error) {
        if (error.code === "DUPLICATE_SALE" && error.data && error.data.sale) return onSaleSaved(error.data.sale, true);
        if (error.network) {                         // outcome unknown: look for the sale before telling the cashier to retry
            try {
                const recent = await ShopWebCloud.sales({ limit: 20 });
                const found = recent.find(s => s.saleNumber === saleNumber);
                if (found) return onSaleSaved(found, true);
                setMessage("#posMessage", "The sale was not saved because the connection failed. Your cart is kept - press Complete Sale to try again.");
            } catch (checkError) {
                setMessage("#posMessage", "The connection failed and we could not confirm whether the sale was saved. Check Recent Sales before trying again.");
            }
            return;
        }
        if (error.code === "INSUFFICIENT_STOCK" || error.code === "PRODUCT_NOT_FOUND") load(["products"]).then(loadPOSOptions);
        setMessage("#posMessage", error.message || "Sale could not be completed. Your cart has been kept.");
    }
}

// ---- recent sales, collecting payments, voiding, receipts ----

function renderSalesHistory() {
    const body = $("#salesHistoryBody");
    const sales = state.sales.slice(0, 20);
    if (!sales.length) { body.innerHTML = emptyRow(9, "No sales recorded yet."); return; }
    body.innerHTML = sales.map(sale => {
        const voided = sale.status === "voided";
        const credit = sale.paymentMethod === "Credit" && !voided;
        const actions = [];
        if (!voided && sale.amountOutstanding > 0) actions.push(`<button class="primary-btn" data-collect-payment="${safe(sale.id)}">Collect ${money(sale.amountOutstanding)}</button>`);
        actions.push(`<button class="secondary-btn" data-receipt="${safe(sale.id)}">Receipt</button>`);
        if (!voided) actions.push(`<button class="danger-btn" data-void-sale="${safe(sale.id)}">Void</button>`);
        return `<tr class="${voided ? "voided-row" : ""}">
            <td>${safe(sale.saleNumber)}${voided ? ' <span class="void-tag">VOID</span>' : ""}</td><td>${dateText(sale.date)}</td>
            <td>${safe(sale.customerName || "Walk-in")}</td>
            <td>${safe(sale.paymentMethod)}${credit && sale.amountOutstanding > 0 ? ` (${money(sale.amountOutstanding)} due)` : ""}</td>
            <td>${sum(sale.items || [], item => item.quantity)}</td><td>${money(sale.revenue)}</td><td>${money(sale.cogs)}</td><td>${money(sale.grossProfit)}</td>
            <td class="action-cell">${actions.join(" ")}</td></tr>`;
    }).join("");
}

function collectPaymentDialog(saleId, outstanding, label) {
    if (writesBlocked()) return Promise.resolve();
    const requestId = randomId();           // same id if the cashier retries inside the dialog -> never recorded twice
    return openModal({
        title: "Collect payment", intro: `${label} — outstanding ${money(outstanding)}`,
        submitLabel: "Record payment",
        fields: [
            { id: "amount", label: "Amount received (KSh)", type: "number", min: "0.01", max: outstanding, step: "0.01", value: outstanding, required: true },
            { id: "method", label: "Payment method", type: "select", options: ["M-Pesa", "Cash", "Card", "Bank"] },
            { id: "reference", label: "Reference (optional, e.g. M-Pesa code)", maxLength: 120 }
        ],
        onSubmit: async values => {
            const amount = Number(values.amount);
            if (!(amount > 0) || amount > outstanding + 0.005) throw new Error(`Enter an amount above zero and at most ${money(outstanding)}.`);
            await ShopWebCloud.collectPayment(saleId, { amount, method: values.method, reference: values.reference, requestId });
        }
    }).then(async saved => {
        if (!saved) return;
        await afterSaleRefresh();
        setMessage("#posMessage", "Payment recorded.", true);
    });
}

$("#salesHistoryBody").addEventListener("click", async event => {
    const collect = event.target.closest("[data-collect-payment]");
    const receipt = event.target.closest("[data-receipt]");
    const voidButton = event.target.closest("[data-void-sale]");
    const find = id => state.sales.find(s => String(s.id) === String(id));
    if (collect) {
        const sale = find(collect.dataset.collectPayment);
        if (sale) collectPaymentDialog(sale.id, sale.amountOutstanding, `${sale.saleNumber} · ${sale.customerName}`);
    } else if (receipt) {
        const sale = find(receipt.dataset.receipt);
        if (sale) printReceipt(sale);
    } else if (voidButton) {
        const sale = find(voidButton.dataset.voidSale);
        if (!sale || writesBlocked()) return;
        openModal({
            title: "Void this sale?", intro: `${sale.saleNumber} (${money(sale.revenue)}). Stock is returned and the sale is removed from profit reports. This cannot be undone.`,
            submitLabel: "Void sale",
            fields: [{ id: "reason", label: "Reason", required: true, maxLength: 200 }],
            onSubmit: async values => { await ShopWebCloud.voidSale(sale.id, { reason: values.reason }); }
        }).then(async saved => { if (saved) { await afterSaleRefresh(); setMessage("#posMessage", "Sale voided and stock returned.", true); } });
    }
});

function renderReceivables() {
    const panel = ensureReceivablesPanel();
    const body = panel.querySelector("tbody");
    const owed = sum(state.receivables, r => r.outstanding);
    panel.querySelector(".receivables-total").textContent = state.receivables.length ? `${state.receivables.length} unpaid sale(s) · ${money(owed)} owed` : "";
    body.innerHTML = state.receivables.length ? state.receivables.map(r => `<tr>
        <td>${safe(r.customerName)}</td><td>${safe(r.saleNumber)}</td><td>${dateText(r.date)}</td><td>${r.ageDays} day(s)</td>
        <td>${money(r.total)}</td><td>${money(r.received)}</td><td class="negative">${money(r.outstanding)}</td>
        <td><button class="primary-btn" data-collect-receivable="${safe(r.saleId)}">Collect</button></td></tr>`).join("")
        : emptyRow(8, "Nobody owes you money right now.");
}

function ensureReceivablesPanel() {
    let panel = $("#receivablesPanel");
    if (panel) return panel;
    panel = document.createElement("div");
    panel.id = "receivablesPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `<div class="chart-header"><div><h2>Customer credit — money owed to you</h2><p class="muted receivables-total"></p></div></div>
        <div class="table-container"><table><thead><tr><th>Customer</th><th>Sale</th><th>Date</th><th>Age</th><th>Total</th><th>Paid</th><th>Outstanding</th><th>Action</th></tr></thead><tbody></tbody></table></div>`;
    $("#pos").appendChild(panel);
    panel.addEventListener("click", event => {
        const button = event.target.closest("[data-collect-receivable]");
        if (!button) return;
        const row = state.receivables.find(r => String(r.saleId) === button.dataset.collectReceivable);
        if (row) collectPaymentDialog(row.saleId, row.outstanding, `${row.saleNumber} · ${row.customerName}`);
    });
    return panel;
}

function printReceipt(sale) {
    const s = state.settings;
    const rows = (sale.items || []).map(i => `<tr><td>${safe(i.productName)}</td><td class="r">${num(i.quantity)}</td><td class="r">${money(i.unitPrice)}</td><td class="r">${money(i.lineRevenue)}</td></tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${safe(sale.saleNumber)}</title><style>
        body{font-family:Arial,sans-serif;font-size:13px;max-width:320px;margin:0 auto;padding:12px;color:#000}
        h1{font-size:17px;text-align:center;margin:0}p{margin:2px 0;text-align:center}table{width:100%;border-collapse:collapse;margin:10px 0}
        td,th{padding:3px 0;text-align:left;border-bottom:1px dashed #999}.r{text-align:right}.tot td{font-weight:bold;border-bottom:0}
        .void{color:#b91c1c;text-align:center;font-weight:bold}</style></head><body>
        <h1>${safe(s.shopName || "ShopWeb")}</h1><p>${safe(s.shopLocation || "")}</p><p>${safe(s.shopPhone || "")}</p>
        <p>Receipt ${safe(sale.saleNumber)}</p><p>${safe(dateText(sale.date))}</p><p>Customer: ${safe(sale.customerName || "Walk-in")}</p>
        ${sale.status === "voided" ? '<p class="void">*** VOIDED ***</p>' : ""}
        <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th></tr></thead><tbody>${rows}</tbody>
        <tfoot><tr class="tot"><td colspan="3">TOTAL</td><td class="r">${money(sale.revenue)}</td></tr>
        <tr><td colspan="3">Paid (${safe(sale.paymentMethod)})</td><td class="r">${money(sale.amountReceived)}</td></tr>
        ${sale.amountOutstanding > 0 ? `<tr class="tot"><td colspan="3">BALANCE DUE</td><td class="r">${money(sale.amountOutstanding)}</td></tr>` : ""}</tfoot></table>
        <p>Thank you for shopping with us!</p></body></html>`;
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    frame.srcdoc = html;
    frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); setTimeout(() => frame.remove(), 2000); };
    document.body.appendChild(frame);
}

$("#printReceiptBtn")?.addEventListener("click", () => { if (lastSale) printReceipt(lastSale); });

// ==========================================
// 6. INVENTORY
// ==========================================

function productOptions(selectId, placeholder) {
    const select = $(selectId);
    const current = select.value;
    select.innerHTML = `<option value="">${placeholder}</option>`;
    state.products.forEach(product => {
        const option = document.createElement("option");
        option.value = product.id;
        option.textContent = `${product.name} (Stock: ${num(product.quantity)})`;
        select.appendChild(option);
    });
    if ([...select.options].some(option => option.value === current)) select.value = current;
}

function loadRestockOptions() {
    productOptions("#restockProduct", "Select product");
    if ($("#adjustProduct")) productOptions("#adjustProduct", "Select product");
}

$("#restockProduct").addEventListener("change", () => {
    const product = state.products.find(item => String(item.id) === $("#restockProduct").value);
    if (product) $("#restockUnitCost").value = product.buyingPrice.toFixed(2);
});

$("#restockForm").addEventListener("submit", event => {
    event.preventDefault();
    withButton($("#restockForm button[type=submit]"), async () => {
        if (!requireReady("#restockMessage")) return;
        const productId = Number($("#restockProduct").value);
        const quantity = Number($("#restockQuantity").value);
        const unitCost = Number($("#restockUnitCost").value);
        if (!productId || !Number.isInteger(quantity) || quantity < 1 || !(unitCost > 0)) {
            return setMessage("#restockMessage", "Enter a product, a whole-number quantity and a unit cost.");
        }
        try {
            const result = await ShopWebCloud.restock({ productId, quantity, unitCost, note: $("#restockSupplier").value.trim() || "Supplier not specified" });
            state.products = state.products.map(p => p.id === result.product.id ? result.product : p);
            $("#restockForm").reset();
            setMessage("#restockMessage", `${quantity} units added. New average unit cost: ${money(result.product.buyingPrice)}.`, true);
            await load(["movements", "dashboard"]);
            renderInventory(); renderProducts(); renderProductSummary(); renderDashboard(); loadPOSOptions(); loadRestockOptions();
        } catch (error) { setMessage("#restockMessage", error.message || "Restock failed. Stock was not changed."); }
    }, "Saving…");
});

$("#adjustForm")?.addEventListener("submit", event => {
    event.preventDefault();
    withButton($("#adjustForm button[type=submit]"), async () => {
        if (!requireReady("#adjustMessage")) return;
        const productId = Number($("#adjustProduct").value);
        const change = Number($("#adjustChange").value);
        const reason = $("#adjustReason").value.trim();
        if (!productId || !Number.isInteger(change) || change === 0 || !reason) {
            return setMessage("#adjustMessage", "Choose a product, enter a non-zero whole-number change (use a minus for losses) and a reason.");
        }
        try {
            const result = await ShopWebCloud.adjustStock({ productId, quantityChange: change, reason });
            state.products = state.products.map(p => p.id === result.product.id ? result.product : p);
            $("#adjustForm").reset();
            setMessage("#adjustMessage", `Stock updated. ${result.product.name} now has ${num(result.product.quantity)}.`, true);
            await load(["movements", "dashboard"]);
            renderInventory(); renderProducts(); renderProductSummary(); renderDashboard(); loadPOSOptions(); loadRestockOptions();
        } catch (error) { setMessage("#adjustMessage", error.message || "Adjustment failed."); }
    }, "Saving…");
});

function renderInventory() {
    const products = state.products;
    setText("#inventoryUnits", num(sum(products, p => p.quantity)));
    setText("#inventoryCostTotal", money(sum(products, p => p.quantity * p.buyingPrice)));
    setText("#inventoryLowCount", products.filter(p => p.quantity <= p.minimumStock).length);
    $("#inventoryTableBody").innerHTML = products.length ? products.map(product => {
        const low = product.quantity <= product.minimumStock;
        return `<tr><td>${safe(product.name)}</td><td>${num(product.quantity)}</td><td>${money(product.buyingPrice)}</td>
            <td>${money(product.quantity * product.buyingPrice)}</td><td>${num(product.minimumStock)}</td>
            <td class="${low ? "stock-low" : "stock-good"}">${low ? "Low stock" : "Healthy"}</td></tr>`;
    }).join("") : emptyRow(6, "No products registered.");
    const movements = state.movements.slice(0, 100);
    $("#movementTableBody").innerHTML = movements.length ? movements.map(m => `<tr>
        <td>${dateText(m.date)}</td><td>${safe(m.productName)}</td><td>${safe(movementLabel(m.type))}</td>
        <td>${m.quantity > 0 ? "+" : ""}${num(m.quantity)}</td><td>${money(m.unitCost)}</td><td>${safe(m.note || "—")}</td></tr>`).join("")
        : emptyRow(6, "No stock movements recorded.");
}

// ==========================================
// 7. CUSTOMERS
// ==========================================

$("#customerForm").addEventListener("submit", event => {
    event.preventDefault();
    withButton($("#customerForm button[type=submit]"), async () => {
        if (!requireReady("#customerMessage")) return;
        const name = $("#customerName").value.trim();
        if (!name) return;
        try {
            const customer = await ShopWebCloud.createCustomer({ name, phone: $("#customerPhone").value.trim(), email: $("#customerEmail").value.trim() });
            state.customers.push(customer);
            state.customers.sort((a, b) => a.name.localeCompare(b.name));
            $("#customerForm").reset();
            setMessage("#customerMessage", "Customer saved.", true);
            renderCustomers(); loadPOSOptions();
        } catch (error) { setMessage("#customerMessage", error.message || "Customer could not be saved."); }
    });
});

$("#searchCustomer").addEventListener("input", renderCustomers);

function renderCustomers() {
    const query = $("#searchCustomer").value.toLowerCase();
    const customers = state.customers.filter(c => `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(query));
    $("#customerTableBody").innerHTML = customers.length ? customers.map(c => `<tr>
        <td>${safe(c.name)}</td><td>${safe(c.phone || "—")}</td><td>${safe(c.email || "—")}</td><td>${c.purchases}</td>
        <td>${money(c.totalSpent)}</td><td class="${c.outstanding > 0 ? "negative" : ""}">${money(c.outstanding)}</td>
        <td><button class="delete-btn" data-delete-customer="${safe(c.id)}">Delete</button></td></tr>`).join("")
        : emptyRow(7, "No customers found.");
}

$("#customerTableBody").addEventListener("click", event => {
    const button = event.target.closest("[data-delete-customer]");
    if (!button || writesBlocked()) return;
    if (!confirm("Delete this customer record? Customers with sales history cannot be deleted.")) return;
    withButton(button, async () => {
        try {
            await ShopWebCloud.deleteCustomer(button.dataset.deleteCustomer);
            state.customers = state.customers.filter(c => String(c.id) !== button.dataset.deleteCustomer);
            renderCustomers(); loadPOSOptions();
            setMessage("#customerMessage", "Customer deleted.", true);
        } catch (error) { setMessage("#customerMessage", error.message || "Customer could not be deleted."); }
    });
});

// ==========================================
// 8. EMPLOYEES
// ==========================================

$("#employeeForm").addEventListener("submit", event => {
    event.preventDefault();
    withButton($("#employeeForm button[type=submit]"), async () => {
        if (!requireReady("#employeeMessage")) return;
        const payload = {
            name: $("#employeeName").value.trim(), role: $("#employeeRole").value,
            phone: $("#employeePhone").value.trim(), startDate: $("#employeeStartDate").value || null
        };
        if (!payload.name) return setMessage("#employeeMessage", "Enter the employee's name.");
        try {
            const employee = await ShopWebCloud.createEmployee(payload);
            state.employees.push(employee);
            $("#employeeForm").reset();
            setMessage("#employeeMessage", "Employee saved.", true);
            renderEmployees();
        } catch (error) { setMessage("#employeeMessage", error.message || "Employee could not be saved."); }
    });
});

function renderEmployees() {
    $("#employeeTableBody").innerHTML = state.employees.length ? state.employees.map(e => `<tr>
        <td>${safe(e.name)}</td><td>${safe(e.role)}</td><td>${safe(e.phone || "—")}</td><td>${safe(e.startDate || "—")}</td>
        <td><button class="delete-btn" data-delete-employee="${safe(e.id)}">Remove</button></td></tr>`).join("")
        : emptyRow(5, "No employees registered.");
}

$("#employeeTableBody").addEventListener("click", event => {
    const button = event.target.closest("[data-delete-employee]");
    if (!button || writesBlocked()) return;
    if (!confirm("Remove this employee from the active staff register?")) return;
    withButton(button, async () => {
        try {
            await ShopWebCloud.archiveEmployee(button.dataset.deleteEmployee);
            state.employees = state.employees.filter(e => String(e.id) !== button.dataset.deleteEmployee);
            renderEmployees();
            setMessage("#employeeMessage", "Employee removed.", true);
        } catch (error) { setMessage("#employeeMessage", error.message || "Employee could not be removed."); }
    });
});

// ==========================================
// 9. EXPENSES
// ==========================================

$("#expenseDate").value = todayISO();

$("#expenseForm").addEventListener("submit", event => {
    event.preventDefault();
    withButton($("#expenseForm button[type=submit]"), async () => {
        if (!requireReady("#expenseMessage")) return;
        const payload = { description: $("#expenseDescription").value.trim(), category: $("#expenseCategory").value, amount: Number($("#expenseAmount").value), date: $("#expenseDate").value };
        if (!(payload.amount > 0) || !payload.date || !payload.description) return setMessage("#expenseMessage", "Enter a description, a valid amount and a date.");
        try {
            await ShopWebCloud.createExpense(payload);
            $("#expenseForm").reset();
            $("#expenseDate").value = todayISO();
            setMessage("#expenseMessage", "Expense saved.", true);
            await load(["expenses", "allTime", "dashboard"]);
            renderExpenses(); renderDashboard();
        } catch (error) { setMessage("#expenseMessage", error.message || "Expense could not be saved."); }
    });
});

function renderExpenses() {
    const month = todayISO().slice(0, 7);
    setText("#expenseMonthTotal", money(state.dashboard ? state.dashboard.month.expenses : sum(state.expenses.filter(e => e.date.startsWith(month)), e => e.amount)));
    setText("#expenseAllTotal", money(state.allTime ? state.allTime.expenses : sum(state.expenses, e => e.amount)));
    setText("#expenseRecordCount", state.expenses.length >= 1000 ? "1000+" : state.expenses.length);
    $("#expenseTableBody").innerHTML = state.expenses.length ? state.expenses.map(e => `<tr>
        <td>${safe(e.date)}</td><td>${safe(e.description)}</td><td>${safe(e.category)}</td><td>${money(e.amount)}</td>
        <td><button class="delete-btn" data-delete-expense="${safe(e.id)}">Delete</button></td></tr>`).join("")
        : emptyRow(5, "No expenses recorded.");
}

$("#expenseTableBody").addEventListener("click", event => {
    const button = event.target.closest("[data-delete-expense]");
    if (!button || writesBlocked()) return;
    if (!confirm("Delete this expense record? This will change profit reports.")) return;
    withButton(button, async () => {
        try {
            await ShopWebCloud.deleteExpense(button.dataset.deleteExpense);
            await load(["expenses", "allTime", "dashboard"]);
            renderExpenses(); renderDashboard();
            setMessage("#expenseMessage", "Expense deleted.", true);
        } catch (error) { setMessage("#expenseMessage", error.message || "Expense could not be deleted."); }
    });
});

// ==========================================
// 10. DASHBOARD (layout unchanged; figures now come from the server)
// ==========================================

let weeklyChart = null;

function renderDashboard() {
    const d = state.dashboard;
    const lowStock = state.products.filter(p => p.quantity <= p.minimumStock);
    setText("#todaySalesAmount", money(d ? d.today.revenue : 0));
    setText("#todayProfitAmount", money(d ? d.today.grossProfit : 0));
    setText("#productsInStock", num(d ? d.stock.units : sum(state.products, p => p.quantity)));
    setText("#lowStockItems", lowStock.length);
    const net = d ? d.month.netProfit : 0;
    setText("#monthNetProfit", money(net));
    $("#monthNetProfit").classList.toggle("negative", net < 0);
    setText("#monthExpenses", money(d ? d.month.expenses : 0));
    setText("#todayDate", new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" }));

    $("#dashboardLowStock").innerHTML = lowStock.length
        ? lowStock.map(p => `<div class="list-row"><span>${safe(p.name)}</span><strong class="stock-low">${num(p.quantity)} left</strong></div>`).join("")
        : "No low-stock products.";
    const recent = state.sales.filter(s => s.status !== "voided").slice(0, 5);
    $("#dashboardRecentSales").innerHTML = recent.length
        ? recent.map(s => `<div class="list-row"><span>${safe(s.customerName || "Walk-in")}<br><small>${dateText(s.date)}</small></span><strong>${money(s.revenue)}</strong></div>`).join("")
        : "No sales recorded yet.";
    renderWeeklyChart();
    renderBusinessHealth();
}

function renderWeeklyChart() {
    const canvas = $("#weeklySalesChart");
    if (typeof Chart === "undefined") { $("#chartFallback").classList.remove("hidden"); return; }
    $("#chartFallback").classList.add("hidden");
    const week = state.dashboard ? state.dashboard.week : [];
    const labels = week.map(day => new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" }));
    if (weeklyChart) weeklyChart.destroy();
    weeklyChart = new Chart(canvas, {
        type: "bar",
        data: { labels, datasets: [
            { label: "Revenue (KSh)", data: week.map(day => day.revenue), backgroundColor: "#2563eb" },
            { label: "Gross Profit (KSh)", data: week.map(day => day.grossProfit), backgroundColor: "#16a34a" }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } }, scales: { y: { beginAtZero: true } } }
    });
}

function ensureBusinessHealthPanel() {
    if ($("#businessHealthPanel")) return;
    const cards = $("#dashboard").querySelector(".dashboard-cards");
    if (!cards) return;
    const panel = document.createElement("section");
    panel.id = "businessHealthPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `<div class="chart-header"><div><h2>Business Health Check</h2><p>Insights based on the records in your ShopWeb account.</p></div>
        <span class="chart-period">Live analysis</span></div><div id="businessHealthInsights" class="simple-list"></div>`;
    cards.insertAdjacentElement("afterend", panel);
}

function renderBusinessHealth() {
    ensureBusinessHealthPanel();
    const container = $("#businessHealthInsights");
    const d = state.dashboard;
    if (!container || !d) return;
    const products = state.products;
    const m = d.month;
    const lowStock = products.filter(p => p.quantity <= p.minimumStock);
    const negative = products.filter(p => p.sellingPrice < p.buyingPrice);
    const thin = products.filter(p => p.sellingPrice >= p.buyingPrice && p.sellingPrice > 0 && (p.sellingPrice - p.buyingPrice) / p.sellingPrice * 100 < 10);
    const insights = [];
    if (!products.length && !m.salesCount && !m.expenses) {
        insights.push({ title: "Let's get started", detail: "Register your first product, record its opening stock and process a test sale to activate your business insights.", type: "info" });
    } else {
        insights.push({ title: m.netProfit >= 0 ? "Monthly profitability" : "Monthly loss warning", detail: `This month's gross profit is ${money(m.grossProfit)} and operating expenses are ${money(m.expenses)}. Net result: ${money(m.netProfit)}.`, type: m.netProfit >= 0 ? "good" : "warning" });
        if (lowStock.length) insights.push({ title: `${lowStock.length} product(s) need attention`, detail: lowStock.slice(0, 5).map(p => `${p.name} (${num(p.quantity)} left; minimum ${num(p.minimumStock)})`).join(" • "), type: "warning" });
        else insights.push({ title: "Stock levels", detail: "No products are currently at or below their minimum stock level.", type: "good" });
        if (negative.length) insights.push({ title: "Loss-making prices detected", detail: negative.map(p => `${p.name}: ${money(p.sellingPrice - p.buyingPrice)} per unit`).join(" • "), type: "warning" });
        if (thin.length) insights.push({ title: "Low-margin products", detail: thin.slice(0, 5).map(p => `${p.name}: ${((p.sellingPrice - p.buyingPrice) / p.sellingPrice * 100).toFixed(1)}% margin`).join(" • "), type: "info" });
        if (d.receivables.total > 0) insights.push({ title: "Unpaid credit sales", detail: `${d.receivables.count} credit sale(s) have ${money(d.receivables.total)} outstanding. This is not cash received.`, type: "warning" });
        if (m.salesCount === 0 && products.length) insights.push({ title: "No sales recorded this month", detail: "There are products in your catalogue, but no sales are recorded for the current month yet.", type: "info" });
        if (m.expenses > m.grossProfit && m.revenue > 0) insights.push({ title: "Expenses exceed gross profit", detail: `Recorded operating expenses exceed gross profit by ${money(m.expenses - m.grossProfit)}. Review costs and pricing.`, type: "warning" });
        insights.push({ title: "Ask the assistant", detail: "Use the chat bubble in the corner to ask things like “Which products are most profitable?” or “What should I restock?”.", type: "info" });
    }
    container.innerHTML = insights.map(item => `<div class="list-row health-row health-${item.type}"><div><strong>${safe(item.title)}</strong><div class="muted">${safe(item.detail)}</div></div></div>`).join("");
}

// ==========================================
// 11. REPORTS
// ==========================================

async function runReport() {
    const startInput = $("#reportStart").value;
    const endInput = $("#reportEnd").value;
    if (startInput && endInput && endInput < startInput) return setMessage("#reportExplanation", "The end date must not be before the start date.");
    const start = startInput || "2000-01-01";
    const end = endInput || todayISO();
    $("#reportExplanation").style.color = "";
    try {
        const [summary, sales] = await Promise.all([
            ShopWebCloud.summary({ start, end }),
            ShopWebCloud.sales({ start, end, status: "completed", limit: 500 })
        ]);
        state.report = { summary, sales, label: startInput || endInput ? `${start} to ${end}` : "all recorded time" };
        renderReport();
    } catch (error) {
        if (![401, 402].includes(error.status)) { $("#reportExplanation").textContent = error.message; $("#reportExplanation").style.color = "#dc2626"; }
    }
}

function renderReport() {
    const r = state.report;
    if (!r) return;
    const s = r.summary;
    setText("#reportRevenue", money(s.revenue)); setText("#reportCOGS", money(s.cogs)); setText("#reportGrossProfit", money(s.grossProfit));
    setText("#reportExpenses", money(s.expenses)); setText("#reportNetProfit", money(s.netProfit)); setText("#reportNetMargin", `${s.netMarginPercent.toFixed(2)}%`);
    $("#reportNetProfit").classList.toggle("negative", s.netProfit < 0);
    $("#reportNetProfit").classList.toggle("positive", s.netProfit > 0);
    const el = $("#reportExplanation");
    el.style.color = "";
    el.textContent = `Revenue of ${money(s.revenue)} less cost of goods sold ${money(s.cogs)} gives gross profit of ${money(s.grossProfit)}. ` +
        `After operating expenses of ${money(s.expenses)}, the recorded net result is ${money(s.netProfit)}. Net margin is net profit or loss divided by sales revenue. ` +
        `Cash actually collected in this period: ${money(s.cashCollected)}; credit still unpaid from these sales: ${money(s.creditOutstandingFromSales)}. ` +
        `This report only includes information recorded in ShopWeb.` +
        (r.sales.total > r.sales.length ? ` The table below shows the latest ${r.sales.length} of ${r.sales.total} sales; the totals above include all of them.` : "");
    $("#reportSalesBody").innerHTML = r.sales.length ? r.sales.map(sale => `<tr><td>${safe(sale.saleNumber)}</td><td>${dateText(sale.date)}</td>
        <td>${safe(sale.customerName || "Walk-in")}</td><td>${money(sale.revenue)}</td><td>${money(sale.cogs)}</td><td>${money(sale.grossProfit)}</td></tr>`).join("")
        : emptyRow(6, "No sales in this date range.");
}

$("#runReportBtn").addEventListener("click", runReport);
$("#allTimeReportBtn").addEventListener("click", () => { $("#reportStart").value = ""; $("#reportEnd").value = ""; runReport(); });

$("#exportReportBtn").addEventListener("click", () => {
    const r = state.report;
    if (!r) return alert("Run a report first.");
    const s = r.summary;
    const rows = [
        ["Sale ID", "Date", "Customer", "Revenue", "COGS", "Gross Profit"],
        ...r.sales.map(sale => [sale.saleNumber, sale.date, sale.customerName || "Walk-in", sale.revenue, sale.cogs, sale.grossProfit]),
        [], ["Financial Summary", "Amount"], ["Period", r.label], ["Revenue", s.revenue], ["Cost of Goods Sold", s.cogs], ["Gross Profit", s.grossProfit],
        ["Operating Expenses", s.expenses], ["Net Profit / Loss", s.netProfit], ["Net Profit Margin (%)", s.netMarginPercent.toFixed(2)],
        ["Cash collected", s.cashCollected], ["Unpaid credit from these sales", s.creditOutstandingFromSales]
    ];
    downloadFile("shopweb-report.csv", rows.map(row => row.map(csvCell).join(",")).join("\r\n"), "text/csv;charset=utf-8;");
});

// ---- Product Intelligence ----

let productIntelligenceRequest = 0;

function renderProductLeader(elementId, product, metricLabel, metricValue) {
    const element = $(`#${elementId}`);
    if (!element) return;
    element.innerHTML = product ? `<strong>${safe(product.name)}</strong><span>${safe(metricLabel)}: ${safe(metricValue)}</span>` : '<span class="pi-empty">No sales recorded this month.</span>';
}

function renderProductIntelligence(data) {
    setText("#productIntelligencePeriod", `Last 7 days: ${data.period.start} to ${data.period.end}`);
    setText("#productIntelligenceMonth", `Current month: ${data.month.start} to ${data.month.end}`);
    const leaders = data.monthlyLeaders || {};
    renderProductLeader("piTopUnits", leaders.units, "Units sold", leaders.units ? `${num(leaders.units.unitsSold)} units` : "");
    renderProductLeader("piTopRevenue", leaders.revenue, "Revenue", leaders.revenue ? money(leaders.revenue.revenue) : "");
    renderProductLeader("piTopProfit", leaders.grossProfit, "Gross profit", leaders.grossProfit ? money(leaders.grossProfit.grossProfit) : "");
    const products = data.products || [];
    setText("#piProductCount", products.length);
    const confidenceText = { limited_availability: "Limited stock coverage", new_product: "New product", good: "Good coverage" };
    $("#productIntelligenceBody").innerHTML = products.length ? products.map(p => {
        const level = p.demandLevel;
        return `<tr><td><strong>${safe(p.name)}</strong><div class="muted">${safe(p.category || "General")}</div></td>
            <td>${num(p.unitsSold)}</td><td>${p.salesDays} / 7</td><td>${p.availableDays} / ${p.observedDays}</td>
            <td>${money(p.revenue)}</td><td>${money(p.grossProfit)}</td>
            <td>${num(p.currentStock)}${p.daysOfStockLeft != null ? `<div class="muted">~${Math.round(p.daysOfStockLeft)} day(s) left</div>` : ""}</td>
            <td><span class="pi-badge pi-${safe(level)}">${level === "high" ? "High" : level === "moderate" ? "Moderate" : "Low"}</span><small class="pi-confidence">${safe(confidenceText[p.confidence] || "")}</small></td>
            <td class="pi-guidance">${safe(p.recommendation)}</td></tr>`;
    }).join("") : emptyRow(9, "No active products found.");
    const monthly = data.monthlyTopProducts || [];
    $("#monthlyProductIntelligenceBody").innerHTML = monthly.length ? monthly.map((p, i) => `<tr><td>${i + 1}</td><td>${safe(p.name)}</td>
        <td>${num(p.unitsSold)}</td><td>${money(p.revenue)}</td><td>${money(p.grossProfit)}</td></tr>`).join("") : emptyRow(5, "No product sales recorded this month.");
}

async function loadProductIntelligence() {
    const body = $("#productIntelligenceBody");
    if (!body || !state.session) return;
    const id = ++productIntelligenceRequest;
    const refresh = $("#refreshProductIntelligenceBtn");
    if (refresh) refresh.disabled = true;
    body.innerHTML = emptyRow(9, "Analysing recent product sales and stock availability…");
    try {
        const data = await ShopWebCloud.productIntelligence();
        if (id === productIntelligenceRequest) renderProductIntelligence(data);
    } catch (error) {
        if (id !== productIntelligenceRequest) return;
        body.innerHTML = emptyRow(9, error.message || "Product intelligence could not be loaded.");
        $("#monthlyProductIntelligenceBody").innerHTML = emptyRow(5, "Monthly rankings are unavailable.");
    } finally {
        if (id === productIntelligenceRequest && refresh) refresh.disabled = false;
    }
}

$("#refreshProductIntelligenceBtn")?.addEventListener("click", loadProductIntelligence);

// ==========================================
// 12. SETTINGS AND BACKUP
// ==========================================

function loadSettingsForm() {
    const s = state.settings;
    $("#shopName").value = s.shopName || "";
    $("#shopPhone").value = s.shopPhone || "";
    $("#shopLocation").value = s.shopLocation || "";
    $("#currency").value = s.currency || "KSh";
    if ($("#displayName")) $("#displayName").value = s.displayName && s.displayName !== "Admin" ? s.displayName : "";
}

$("#settingsForm").addEventListener("submit", event => {
    event.preventDefault();
    if (writesBlocked("#settingsMessage")) return;
    withButton($("#settingsForm button[type=submit]"), async () => {
        try {
            state.settings = await ShopWebCloud.updateSettings({
                shopName: $("#shopName").value.trim(), shopPhone: $("#shopPhone").value.trim(),
                shopLocation: $("#shopLocation").value.trim(), currency: $("#currency").value,
                displayName: $("#displayName") ? $("#displayName").value.trim() : undefined
            });
            applyDisplayName();
            $("#headerShopName").textContent = state.settings.shopName || "My Shop";
            setMessage("#settingsMessage", "Settings saved successfully.", true);
            renderAll();
        } catch (error) { setMessage("#settingsMessage", error.message || "Settings could not be saved."); }
    });
});

$("#backupDataBtn").addEventListener("click", () => {
    const backup = {
        exportedAt: new Date().toISOString(), note: "Backup of the records currently loaded from ShopWeb Cloud (latest 100 sales, 500 stock movements, 1000 expenses).",
        products: state.products, sales: state.sales, movements: state.movements, customers: state.customers,
        employees: state.employees, expenses: state.expenses, settings: state.settings
    };
    downloadFile("shopweb-backup.json", JSON.stringify(backup, null, 2), "application/json");
});

// ==========================================
// 13. HELP CENTRE
// ==========================================

function renderHelpPage() {
    const page = ensurePage("Help");
    page.innerHTML = `
        <div class="page-heading"><div><h1>ShopWeb Help Centre</h1><p>Guides for using the main parts of your shop management system.</p></div></div>
        <div class="panel help-panel"><h2>Getting started</h2><ol>
            <li>Open Settings and enter your shop details.</li>
            <li>Register products in Products, including buying cost, selling price and opening quantity.</li>
            <li>Use Inventory to record later stock purchases, restocking and stock corrections.</li>
            <li>Use Point of Sale to add products to a cart and complete sales; print a receipt afterwards.</li>
            <li>Add customers before selling on credit, and collect payments from the credit panel.</li>
            <li>Record rent, electricity, transport and other running costs in Expenses.</li>
            <li>Use Reports and the Dashboard to review performance, and ask the assistant (chat bubble) anything about your shop.</li></ol></div>
        <div class="panel section-gap help-panel"><h2>Understanding the numbers</h2>
            <p><strong>Sales revenue:</strong> money charged for goods sold, before considering whether a credit customer has paid.</p>
            <p><strong>COGS:</strong> the recorded cost of the products that were sold.</p>
            <p><strong>Gross profit:</strong> sales revenue minus COGS.</p>
            <p><strong>Net result:</strong> gross profit minus recorded operating expenses. It is only as complete as the records entered.</p>
            <p><strong>Inventory value:</strong> the estimated cost value of unsold stock. Stock purchases are not treated as operating expenses.</p></div>
        <div class="panel section-gap help-panel"><h2>Important reminders</h2><ul>
            <li>Use Inventory — not product editing — to change stock quantities.</li>
            <li>Record every stock purchase so the average unit cost stays meaningful.</li>
            <li>Made a mistake on a sale? Void it from Recent Sales (stock is returned automatically).</li>
            <li>Credit sales are outstanding until payment is collected; do not treat them as cash received.</li>
            <li>Your data is stored in the ShopWeb cloud. Download a backup from Settings now and then. Sign out on shared computers.</li></ul></div>`;
}

// ==========================================
// 14. START / STOP (controlled by auth.js)
// ==========================================

function displayName() {
    const name = state.session?.user?.fullName;

    return (typeof name === "string" && name.trim())
        ? name.trim()
        : "Admin";
}

function applyDisplayName() {
    setText("#welcomeName", displayName());
    setText("#headerUser", displayName().toUpperCase());
}

function applySession(session) {
    applyDisplayName();
    $("#headerShopName").textContent = state.demo ? "Demo Shop (sample data)" : ((session.business && session.business.name) || "My Shop");
}

/** Explore mode: never-paid accounts browse a sample shop; expired accounts browse their own records. Both read-only. */
function renderExploreBanner() {
    const banner = $("#exploreBanner");
    document.body.classList.toggle("explore-mode", state.explore);
    if (!banner) return;
    banner.innerHTML = "";
    banner.hidden = !state.explore;
    if (!state.explore) return;
    const lead = document.createElement("strong");
    const ended = state.subStatus === "free_ended";
    lead.textContent = state.demo ? "You're exploring a demo shop." : ended ? "The free period has ended." : "Your subscription has expired.";
    const rest = document.createTextNode(state.demo
        ? " It has sample data so you can look around and ask the assistant. Saving, selling and editing are switched off until you subscribe."
        : ended ? " Your records are safe. You can still view them and ask the assistant, but adding and editing are switched off until you subscribe."
        : " You can still view your records and ask the assistant, but changes are switched off until you renew.");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "primary-btn";
    button.textContent = state.demo ? "Subscribe to unlock" : ended ? "Subscribe" : "Renew subscription";
    button.addEventListener("click", () => window.ShopWebAuth && window.ShopWebAuth.showSubscription());
    banner.append(lead, rest, button);
}

function longDate(iso) {
    const d = new Date(`${iso}T12:00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** "Free until 28 February 2027. From 1 March 2027: KSh 300 per month." (only while the free period is running) */
function renderFreeBanner() {
    const banner = $("#freeBanner");
    if (!banner) return;
    const sub = (state.session && state.session.subscription) || {};
    banner.hidden = !(sub.free && sub.freeUntil);
    if (banner.hidden) { banner.textContent = ""; return; }
    banner.textContent = `ShopWeb is free until ${longDate(sub.freeUntil)}. From ${longDate(sub.billingStarts)} it costs KSh ${Number(sub.amountKES || 300).toLocaleString("en-KE")} per month. Your records stay safe either way.`;
}

async function startApp(session) {
    state.session = session;
    state.ready = false;
    const sub = session.subscription || {};
    state.explore = !sub.active;
    state.demo = !!sub.demo;
    state.subStatus = sub.status || "";
    renderExploreBanner();
    renderFreeBanner();
    applySession(session);
    if (!$("#expenseDate").value) $("#expenseDate").value = todayISO();
    navigate("dashboard", { refresh: false, updateHash: false });
    await loadEverything();
    const hash = location.hash.slice(1);
    if (hash && hash !== "dashboard" && document.querySelector(`#sideBar nav a[href="#${CSS.escape(hash)}"]`)) navigate(hash);
}

function resetApp() {
    const safely = action => { try { action(); } catch (error) { console.warn("ShopWeb reset step skipped:", error.message); } };
    state.session = null;
    state.ready = false;
    state.explore = false;
    state.demo = false;
    state.subStatus = "";
    safely(renderExploreBanner);
    safely(renderFreeBanner);
    Object.assign(state, { products: [], movements: [], sales: [], customers: [], employees: [], expenses: [], receivables: [], dashboard: null, allTime: null, report: null });
    state.settings = { shopName: "My Shop", shopPhone: "", shopLocation: "", currency: "KSh", displayName: "Admin" };
    cart = []; cartSaleNumber = null; lastSale = null;
    productIntelligenceRequest++;
    safely(() => { if (weeklyChart) { weeklyChart.destroy(); weeklyChart = null; } });
    safely(() => { const modal = $("#modalRoot"); if (modal) modal.innerHTML = ""; });
    safely(() => showAppBanner(""));
    safely(() => document.querySelectorAll("#appContent form").forEach(form => form.reset()));
    safely(() => { const date = $("#expenseDate"); if (date) date.value = todayISO(); });   // form.reset() blanked it
    safely(() => document.querySelectorAll("#appContent tbody").forEach(body => { body.innerHTML = ""; }));
    safely(() => ["#dashboardLowStock", "#dashboardRecentSales"].forEach(selector => { const e = $(selector); if (e) e.textContent = ""; }));
    safely(() => document.querySelectorAll("#appContent [id$='Message']").forEach(element => { element.textContent = ""; }));
    safely(() => { const form = $("#productForm"); if (form) form.classList.add("hidden"); });
    safely(() => { const health = $("#businessHealthInsights"); if (health) health.innerHTML = ""; });
    safely(() => { const receipt = $("#printReceiptBtn"); if (receipt) receipt.classList.add("hidden"); });
    safely(applyDisplayName);
    safely(() => history.replaceState(null, "", location.pathname));
    safely(() => navigate("dashboard", { refresh: false, updateHash: false }));
}

window.ShopWebApp = Object.freeze({ start: startApp, reset: resetApp, navigate, state: () => state, displayName });
