/* ==========================================
   SHOPWEB MANAGEMENT SYSTEM  (debugged + financial upgrade)
   Frontend JavaScript - Storage: localStorage
========================================== */

"use strict";

// ==========================================
// 1. STORAGE + HELPERS
// ==========================================

const STORAGE = {
    products: "shopWebProducts",
    sales: "shopWebSales",
    movements: "shopWebMovements",
    customers: "shopWebCustomers",
    employees: "shopWebEmployees",
    expenses: "shopWebExpenses",
    settings: "shopWebSettings"
};

const $ = selector => document.querySelector(selector);

// Safe event binding: a missing element logs a warning instead of crashing the whole app.
function on(selector, eventName, handler) {
    const element = $(selector);
    if (!element) {
        console.warn("ShopWeb: element not found:", selector);
        return;
    }
    element.addEventListener(eventName, handler);
}

function setText(selector, value) {
    const element = $(selector);
    if (element) element.textContent = value;
}

function read(key, fallback = []) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return value === null ? fallback : value;
    } catch (error) {
        console.error("Storage error:", error);
        return fallback;
    }
}

function write(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
    } catch (error) {
        alert("Could not save data. Browser storage may be full or blocked. Download a backup now.");
        console.error("Storage write error:", error);
        return false;
    }
}

const getProducts = () => read(STORAGE.products, []);
const getSales = () => read(STORAGE.sales, []);
const getMovements = () => read(STORAGE.movements, []);
const getCustomers = () => read(STORAGE.customers, []);
const getEmployees = () => read(STORAGE.employees, []);
const getExpenses = () => read(STORAGE.expenses, []);

function getSettings() {
    return read(STORAGE.settings, {
        shopName: "My Shop",
        shopPhone: "",
        shopLocation: "",
        currency: "KSh"
    });
}

function uid() {
    return Date.now() + "-" + Math.random().toString(16).slice(2, 8);
}

function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

// Browser's local calendar date (Kenya is UTC+3), never UTC.
function todayISO() {
    return localDateKey(new Date());
}

/* FIX: timestamps are stored as UTC ISO strings. Slicing them gives the UTC date,
   so a sale at 01:00 Nairobi time landed on "yesterday". dayKey converts to the
   LOCAL date; plain YYYY-MM-DD values (expenses) are returned unchanged. */
function dayKey(value) {
    const text = String(value ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : localDateKey(date);
}

const monthOf = value => dayKey(value).slice(0, 7);

function isSameDay(date, day = todayISO()) {
    return dayKey(date) === day;
}

function isBetween(date, start, end) {
    const value = dayKey(date);
    return (!start || value >= start) && (!end || value <= end);
}

function money(value) {
    const currency = getSettings().currency || "KSh";
    return `${currency} ${Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;
}

function safe(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function sum(items, callback) {
    return items.reduce((total, item) => total + (Number(callback(item)) || 0), 0);
}

function pct(value) {
    return `${Number(value || 0).toFixed(1)}%`;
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

// ---- sale accessors (support return-adjusted and older records) ----

function itemRevenue(item) {
    return Number(item.revenue ?? Number(item.quantity || 0) * Number(item.sellingPrice ?? item.price ?? 0)) || 0;
}

function itemCost(item) {
    return Number(item.cost ?? Number(item.quantity || 0) * Number(item.unitCost ?? 0)) || 0;
}

function saleRevenue(sale) {
    return Number(sale.netRevenue ?? sale.revenue ?? 0) || 0;
}

function saleCost(sale) {
    if (sale.netCOGS != null) return Number(sale.netCOGS) || 0;
    if (sale.costOfGoodsSold != null) return Number(sale.costOfGoodsSold) || 0;
    if (sale.cogs != null) return Number(sale.cogs) || 0;
    return sum(sale.items || [], itemCost);
}

function saleProfit(sale) {
    return Number(sale.netGrossProfit ?? sale.grossProfit ?? (saleRevenue(sale) - saleCost(sale))) || 0;
}

function saleOutstanding(sale) {
    if (sale.amountOutstanding != null) return Math.max(0, Number(sale.amountOutstanding) || 0);
    return sale.paymentMethod === "Credit" ? saleRevenue(sale) : 0;
}

// Cash actually received on a sale up to now, for a single day or month (cash-basis view).
function cashEvents(sales) {
    const events = [];
    sales.forEach(sale => {
        if (sale.paymentMethod !== "Credit") {
            events.push({ date: sale.date, amount: saleRevenue(sale) });
        }
        (sale.payments || []).forEach(payment => {
            events.push({ date: payment.date, amount: Number(payment.amount) || 0 });
        });
    });
    return events;
}


// ==========================================
// 2. NAVIGATION
// ==========================================

const menuBtn = $("#menuBtn");
const sideBar = $("#sideBar");

function appContentElement() {
    return $("#appContent") || document.querySelector(".page")?.parentElement || document.body;
}

// Help and Financial Knowledge pages are created on demand.
function ensurePage(id) {
    let page = document.getElementById(id);
    if (!page && (id === "Help" || id === "FinancialKnowledge")) {
        page = document.createElement("section");
        page.id = id;
        page.className = "page";
        appContentElement().appendChild(page);
    }
    return page;
}

function showPage(target, link) {
    if (!ensurePage(target)) return;

    document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("active", page.id === target);
    });

    document.querySelectorAll("#sideBar nav a").forEach(item => {
        item.classList.toggle("active-link", item.getAttribute("href") === `#${target}`);
    });

    history.replaceState(null, "", `#${target}`);
    refreshPage(target);

    if (window.innerWidth < 750 && sideBar) sideBar.classList.add("hidden");
}

function ensureFinancialKnowledgeNav() {
    const nav = $("#sideBar nav");
    if (!nav || $("#financialKnowledgeNav")) return;
    const link = document.createElement("a");
    link.id = "financialKnowledgeNav";
    link.href = "#FinancialKnowledge";
    link.textContent = "Financial Knowledge";
    nav.appendChild(link);
}

function bindNavigation() {
    if (menuBtn && sideBar) {
        menuBtn.addEventListener("click", () => {
            sideBar.classList.toggle("hidden");
            menuBtn.setAttribute("aria-expanded", String(!sideBar.classList.contains("hidden")));
        });
    }

    // One delegated handler covers every link, including ones added by JavaScript.
    const nav = $("#sideBar nav");
    if (!nav) return;
    nav.addEventListener("click", event => {
        const link = event.target.closest("a");
        if (!link || !link.getAttribute("href")?.startsWith("#")) return;
        event.preventDefault();
        showPage(link.getAttribute("href").slice(1), link);
    });
}

function refreshPage(id) {
    const actions = {
        dashboard: renderDashboard,
        pos: () => {
            loadPOSOptions();
            renderCart();
            renderSalesHistory();
            renderReceivables();
        },
        products: () => {
            renderProducts();
            renderProductSummary();
        },
        inventory: () => {
            loadRestockOptions();
            renderInventory();
        },
        customers: renderCustomers,
        employees: renderEmployees,
        expenses: renderExpenses,
        reports: runReport,
        settings: () => {
            loadSettingsForm();
            ensureRestoreControl();
        },
        Help: renderHelpPage,
        FinancialKnowledge: renderFinancialKnowledge
    };

    if (actions[id]) actions[id]();
}

// Refresh everything that depends on sales / stock / expenses.
function refreshAll() {
    renderProducts();
    renderProductSummary();
    loadPOSOptions();
    loadRestockOptions();
    renderInventory();
    renderSalesHistory();
    renderReceivables();
    renderCustomers();
    renderExpenses();
    renderDashboard();
    runReport();
}


// ==========================================
// 3. PRODUCT MANAGEMENT
// ==========================================

const productForm = $("#productForm");

function resetProductForm() {
    if (!productForm) return;
    productForm.reset();
    const stock = $("#productStock");
    if (stock) {
        stock.readOnly = false;
        stock.title = "Opening stock for a new product";
    }
    const editing = $("#editingProductId");
    if (editing) editing.value = "";
}

on("#addProductBtn", "click", () => {
    resetProductForm();
    productForm.classList.remove("hidden");
    setText("#productFormTitle", "Register Product");
    setMessage("#formMessage", "");
    productForm.scrollIntoView({ behavior: "smooth" });
});

on("#cancelProductBtn", "click", () => {
    resetProductForm();
    productForm.classList.add("hidden");
});

on("#productForm", "submit", event => {
    event.preventDefault();

    const products = getProducts();
    const editId = $("#editingProductId").value;
    const name = $("#productName").value.trim();
    const category = $("#productCategory").value.trim();
    const buying = Number($("#buyingPrice").value);
    const selling = Number($("#sellingPrice").value);
    const quantity = Number($("#productStock").value);
    const minimum = Number($("#minimumStock").value);

    if (
        !name || !category ||
        !(buying > 0) || !(selling > 0) ||
        !Number.isInteger(quantity) || quantity < 0 ||
        !Number.isInteger(minimum) || minimum < 0
    ) {
        setMessage("#formMessage", "Please enter valid product details.");
        return;
    }

    const duplicate = products.some(item =>
        item.active !== false &&
        String(item.id) !== String(editId) &&
        item.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
        setMessage("#formMessage", "A product with this name already exists. Use Inventory to add stock.");
        return;
    }

    if (selling < buying &&
        !confirm(`Selling price (${money(selling)}) is BELOW buying cost (${money(buying)}). You will lose ${money(buying - selling)} on every unit. Save anyway?`)) {
        return;
    }

    if (editId) {
        const product = products.find(item => String(item.id) === String(editId));
        if (!product) return;
        product.name = name;
        product.category = category;
        product.buyingPrice = buying;
        product.sellingPrice = selling;
        product.minimumStock = minimum;
        setMessage("#formMessage", "Product details updated. Use Inventory to change stock.", true);
    } else {
        const product = {
            id: uid(),
            name,
            category,
            buyingPrice: buying,
            sellingPrice: selling,
            quantity,
            minimumStock: minimum,
            active: true,
            createdAt: new Date().toISOString()
        };
        products.push(product);

        if (quantity > 0) {
            const movements = getMovements();
            movements.unshift({
                id: uid(),
                date: new Date().toISOString(),
                productId: product.id,
                productName: name,
                type: "Opening stock",
                quantity,
                unitCost: buying,
                note: "Initial product registration"
            });
            write(STORAGE.movements, movements);
        }
        setMessage("#formMessage", "Product saved successfully.", true);
    }

    write(STORAGE.products, products);
    resetProductForm();
    refreshAll();

    if (!editId) productForm.classList.add("hidden");
});

on("#searchProduct", "input", renderProducts);

function renderProducts() {
    const body = $("#productTableBody");
    if (!body) return;

    const query = ($("#searchProduct")?.value || "").trim().toLowerCase();

    const products = getProducts()
        .filter(product => product.active !== false)
        .filter(product => `${product.name} ${product.category}`.toLowerCase().includes(query));

    setText("#productCountLabel", `${products.length} product(s)`);

    if (!products.length) {
        body.innerHTML = emptyRow(9, "No products found.");
        return;
    }

    body.innerHTML = products.map(product => {
        const unitProfit = Number(product.sellingPrice) - Number(product.buyingPrice);
        const margin = Number(product.sellingPrice) > 0
            ? unitProfit / Number(product.sellingPrice) * 100
            : 0;
        const low = Number(product.quantity) <= Number(product.minimumStock);

        return `
            <tr>
                <td>${safe(product.name)}</td>
                <td>${safe(product.category)}</td>
                <td>${money(product.buyingPrice)}</td>
                <td>${money(product.sellingPrice)}</td>
                <td class="${unitProfit < 0 ? "negative" : "positive"}">${money(unitProfit)}</td>
                <td>${margin.toFixed(2)}%</td>
                <td>${Number(product.quantity)}</td>
                <td class="${low ? "stock-low" : "stock-good"}">${low ? "Low stock" : "In stock"}</td>
                <td>
                    <button class="edit-btn" data-edit-product="${safe(product.id)}">Edit</button>
                    <button class="delete-btn" data-archive-product="${safe(product.id)}">Archive</button>
                </td>
            </tr>`;
    }).join("");
}

on("#productTableBody", "click", event => {
    const edit = event.target.closest("[data-edit-product]");
    const archive = event.target.closest("[data-archive-product]");

    if (edit) {
        const product = getProducts().find(item => String(item.id) === edit.dataset.editProduct);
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
        setText("#productFormTitle", "Edit Product Details");
        setMessage("#formMessage", "");

        productForm.classList.remove("hidden");
        productForm.scrollIntoView({ behavior: "smooth" });
    }

    if (archive) {
        const products = getProducts();
        const product = products.find(item => String(item.id) === archive.dataset.archiveProduct);
        if (!product) return;
        if (!confirm(`Archive ${product.name}? Its sales history is kept.`)) return;

        product.active = false;
        write(STORAGE.products, products);
        refreshAll();
    }
});

function renderProductSummary() {
    const products = getProducts().filter(product => product.active !== false);

    setText("#totalProducts", products.length);
    setText("#inventoryValue", money(sum(products, p => Number(p.quantity) * Number(p.buyingPrice))));
    setText("#potentialProfit", money(sum(products, p =>
        Number(p.quantity) * (Number(p.sellingPrice) - Number(p.buyingPrice))
    )));
}


// ==========================================
// 4. POINT OF SALE
// ==========================================

let cart = [];

function loadPOSOptions() {
    const select = $("#posProduct");
    if (!select) return;

    const current = select.value;
    select.innerHTML = `<option value="">Choose a product</option>`;

    getProducts()
        .filter(product => product.active !== false && Number(product.quantity) > 0)
        .forEach(product => {
            const option = document.createElement("option");
            option.value = product.id;
            option.textContent = `${product.name} — ${money(product.sellingPrice)} (${product.quantity} available)`;
            select.appendChild(option);
        });

    if ([...select.options].some(option => option.value === current)) {
        select.value = current;
    }

    const customerSelect = $("#posCustomer");
    if (customerSelect) {
        const selected = customerSelect.value;
        customerSelect.innerHTML =
            '<option value="">Walk-in customer</option>' +
            getCustomers().map(customer =>
                `<option value="${safe(customer.id)}">${safe(customer.name)}</option>`
            ).join("");
        customerSelect.value = selected;
    }
}

on("#posProduct", "change", () => {
    const product = getProducts().find(item => String(item.id) === $("#posProduct").value);
    const info = $("#posProductInfo");
    if (!info) return;

    if (!product) {
        info.textContent = "Select a product to see its price and available stock.";
        return;
    }

    info.innerHTML = `
        <strong>${safe(product.name)}</strong><br>
        Selling price: ${money(product.sellingPrice)}<br>
        Available stock: ${Number(product.quantity)}`;
});

on("#addToCartBtn", "click", () => {
    const id = $("#posProduct").value;
    const quantity = Number($("#posQuantity").value);
    const product = getProducts().find(item => String(item.id) === String(id));

    if (!product) {
        setMessage("#posMessage", "Please select a product.");
        return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
        setMessage("#posMessage", "Enter a valid whole-number quantity.");
        return;
    }

    const existing = cart.find(item => String(item.productId) === String(id));
    const quantityInCart = existing ? existing.quantity : 0;

    if (quantity + quantityInCart > Number(product.quantity)) {
        setMessage("#posMessage", `Not enough stock. Available: ${product.quantity}.`);
        return;
    }

    if (existing) {
        existing.quantity += quantity;
    } else {
        cart.push({
            productId: product.id,
            name: product.name,
            quantity,
            sellingPrice: Number(product.sellingPrice),
            unitCost: Number(product.buyingPrice)
        });
    }

    $("#posQuantity").value = 1;
    setMessage("#posMessage", "Product added to cart.", true);
    renderCart();
});

function renderCart() {
    const body = $("#cartTableBody");
    if (!body) return;

    if (!cart.length) {
        body.innerHTML = emptyRow(5, "Your cart is empty.");
        setText("#cartTotal", money(0));
        return;
    }

    body.innerHTML = cart.map((item, index) => `
        <tr>
            <td>${safe(item.name)}</td>
            <td>${item.quantity}</td>
            <td>${money(item.sellingPrice)}</td>
            <td>${money(item.quantity * item.sellingPrice)}</td>
            <td>
                <button type="button" class="remove-cart-btn" data-remove-cart="${index}">Remove</button>
            </td>
        </tr>`).join("");

    setText("#cartTotal", money(sum(cart, item => item.quantity * item.sellingPrice)));
}

on("#cartTableBody", "click", event => {
    const button = event.target.closest("[data-remove-cart]");
    if (!button) return;
    const index = Number(button.dataset.removeCart);
    if (!Number.isInteger(index) || !cart[index]) return;
    cart.splice(index, 1);
    renderCart();
});

on("#clearCartBtn", "click", () => {
    cart = [];
    renderCart();
    setMessage("#posMessage", "Cart cleared.", true);
});

on("#checkoutBtn", "click", () => {
    if (!cart.length) {
        setMessage("#posMessage", "Your cart is empty.");
        return;
    }

    const products = getProducts();

    // Validate all stock before processing.
    for (const item of cart) {
        const product = products.find(p => String(p.id) === String(item.productId));
        if (!product || product.active === false || Number(product.quantity) < item.quantity) {
            setMessage("#posMessage", `Stock changed for ${item.name}. Review your cart.`);
            loadPOSOptions();
            return;
        }
    }

    const paymentMethod = $("#paymentMethod").value;
    const isCredit = paymentMethod === "Credit";
    const customerId = $("#posCustomer").value || null;
    const customer = getCustomers().find(c => String(c.id) === String(customerId));

    // Wise rule: you cannot collect from "Walk-in". Credit needs a named customer.
    if (isCredit && !customer) {
        setMessage("#posMessage", "Credit sales need a registered customer so you know who owes you. Add the customer first.");
        return;
    }

    const items = cart.map(item => ({
        productId: item.productId,
        productName: item.name,
        quantity: item.quantity,
        sellingPrice: item.sellingPrice,
        unitCost: item.unitCost,
        revenue: item.quantity * item.sellingPrice,
        cost: item.quantity * item.unitCost,
        grossProfit: item.quantity * (item.sellingPrice - item.unitCost)
    }));

    const revenue = sum(items, item => item.revenue);
    const cogs = sum(items, item => item.cost);
    const grossProfit = revenue - cogs;

    const sale = {
        id: uid(),
        date: new Date().toISOString(),
        customerId,
        customerName: customer ? customer.name : "Walk-in",
        paymentMethod,
        // Credit sales are receivables, not cash received.
        amountReceived: isCredit ? 0 : revenue,
        amountOutstanding: isCredit ? revenue : 0,
        paymentStatus: isCredit ? "Unpaid" : "Paid",
        payments: [],
        items,
        revenue,
        costOfGoodsSold: cogs,
        grossProfit
    };

    // Reduce stock + record movements.
    const movements = getMovements();
    cart.forEach(item => {
        const product = products.find(p => String(p.id) === String(item.productId));
        product.quantity = Number(product.quantity) - item.quantity;
    });
    items.forEach(item => {
        movements.unshift({
            id: uid(),
            date: sale.date,
            productId: item.productId,
            productName: item.productName,
            type: "Sale",
            quantity: -item.quantity,
            unitCost: item.unitCost,
            note: `Sale ${sale.id}`
        });
    });

    const sales = getSales();
    sales.unshift(sale);

    write(STORAGE.products, products);
    write(STORAGE.sales, sales);
    write(STORAGE.movements, movements);

    cart = [];
    renderCart();
    refreshAll();

    setMessage(
        "#posMessage",
        `Sale completed! Revenue: ${money(revenue)} | Gross profit: ${money(grossProfit)}` +
        (isCredit ? " | Recorded as unpaid credit." : ""),
        true
    );
});


// ==========================================
// 5. SALES HISTORY + CUSTOMER CREDIT (RECEIVABLES)
// ==========================================

// Table columns: Sale ID, Date, Customer, Payment, Items, Revenue, Cost, Gross profit.
function renderSalesHistory() {
    const body = $("#salesHistoryBody");
    if (!body) return;

    const sales = getSales().slice(0, 20);

    if (!sales.length) {
        body.innerHTML = emptyRow(8, "No sales recorded yet.");
        return;
    }

    body.innerHTML = sales.map(sale => {
        const due = saleOutstanding(sale);
        return `
        <tr>
            <td>${safe(String(sale.id).slice(-10))}</td>
            <td>${dateText(sale.date)}</td>
            <td>${safe(sale.customerName || "Walk-in")}</td>
            <td>${safe(sale.paymentMethod || "—")}${due > 0 ? ` (${money(due)} due)` : ""}</td>
            <td>${sum(sale.items || [], item => item.quantity)}</td>
            <td>${money(saleRevenue(sale))}</td>
            <td>${money(saleCost(sale))}</td>
            <td>${money(saleProfit(sale))}</td>
        </tr>`;
    }).join("");
}

function ensureReceivablesPanel() {
    if ($("#receivablesPanel")) return $("#receivablesPanel");
    const host = $("#pos");
    if (!host) return null;

    const panel = document.createElement("section");
    panel.id = "receivablesPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `
        <h2>Customer credit — money owed to you</h2>
        <p class="muted">Credit sales count as sales but are not cash until the customer pays. Record each payment here.</p>
        <div id="receivablesList" class="simple-list"></div>
        <p id="receivablesMessage" class="muted"></p>`;
    host.appendChild(panel);

    panel.addEventListener("click", event => {
        const button = event.target.closest("[data-pay-sale]");
        if (!button) return;
        const saleId = button.dataset.paySale;
        const input = panel.querySelector(`[data-pay-input="${CSS.escape(saleId)}"]`);
        recordPayment(saleId, Number(input?.value));
    });

    return panel;
}

function renderReceivables() {
    const panel = ensureReceivablesPanel();
    if (!panel) return;

    const list = $("#receivablesList");
    const owing = getSales().filter(sale => saleOutstanding(sale) > 0);

    if (!owing.length) {
        list.textContent = "No customers currently owe you money.";
        return;
    }

    const total = sum(owing, saleOutstanding);

    list.innerHTML =
        `<div class="list-row"><strong>Total owed to you</strong><strong>${money(total)}</strong></div>` +
        owing.map(sale => {
            const due = saleOutstanding(sale);
            const ageDays = Math.floor((Date.now() - new Date(sale.date).getTime()) / 86400000);
            return `
            <div class="list-row">
                <span>
                    <strong>${safe(sale.customerName)}</strong><br>
                    <small>${dateText(sale.date)} · ${ageDays} day(s) old · Total ${money(saleRevenue(sale))}</small>
                </span>
                <span>
                    <strong class="${ageDays > 30 ? "stock-low" : ""}">${money(due)}</strong>
                    <input type="number" min="0.01" max="${due}" step="0.01" value="${due.toFixed(2)}"
                           data-pay-input="${safe(sale.id)}" style="width:110px" aria-label="Payment amount">
                    <button type="button" class="secondary-btn" data-pay-sale="${safe(sale.id)}">Record payment</button>
                </span>
            </div>`;
        }).join("");
}

function recordPayment(saleId, amount) {
    const sales = getSales();
    const sale = sales.find(item => String(item.id) === String(saleId));
    const message = $("#receivablesMessage");
    if (!sale) return;

    const due = saleOutstanding(sale);

    if (!(amount > 0) || amount > due + 0.0001) {
        if (message) {
            message.style.color = "#dc2626";
            message.textContent = `Enter an amount between 0 and ${money(due)}.`;
        }
        return;
    }

    sale.payments = sale.payments || [];
    sale.payments.push({ id: uid(), date: new Date().toISOString(), amount });
    sale.amountReceived = (Number(sale.amountReceived) || 0) + amount;
    sale.amountOutstanding = Math.max(0, +(due - amount).toFixed(2));
    sale.paymentStatus = sale.amountOutstanding === 0 ? "Paid" : "Part paid";

    write(STORAGE.sales, sales);
    refreshAll();

    const updated = $("#receivablesMessage");
    if (updated) {
        updated.style.color = "#16a34a";
        updated.textContent = `Payment of ${money(amount)} recorded.`;
    }
}


// ==========================================
// 6. INVENTORY MANAGEMENT
// ==========================================

function loadRestockOptions() {
    const select = $("#restockProduct");
    if (!select) return;

    const current = select.value;
    select.innerHTML = `<option value="">Select product</option>`;

    getProducts()
        .filter(product => product.active !== false)
        .forEach(product => {
            const option = document.createElement("option");
            option.value = product.id;
            option.textContent = `${product.name} (Stock: ${product.quantity})`;
            select.appendChild(option);
        });

    if ([...select.options].some(option => option.value === current)) {
        select.value = current;
    }
}

on("#restockProduct", "change", () => {
    const product = getProducts().find(item => String(item.id) === $("#restockProduct").value);
    if (product) $("#restockUnitCost").value = Number(product.buyingPrice).toFixed(2);
});

on("#restockForm", "submit", event => {
    event.preventDefault();

    const id = $("#restockProduct").value;
    const quantity = Number($("#restockQuantity").value);
    const cost = Number($("#restockUnitCost").value);
    const products = getProducts();
    const product = products.find(item => String(item.id) === String(id));

    if (!product || !Number.isInteger(quantity) || quantity < 1 || !(cost > 0)) {
        setMessage("#restockMessage", "Enter a product, valid quantity and unit cost.");
        return;
    }

    // Weighted-average unit cost.
    const oldQuantity = Number(product.quantity);
    const oldCost = Number(product.buyingPrice);
    product.buyingPrice = (oldQuantity * oldCost + quantity * cost) / (oldQuantity + quantity);
    product.quantity = oldQuantity + quantity;

    const movements = getMovements();
    movements.unshift({
        id: uid(),
        date: new Date().toISOString(),
        productId: product.id,
        productName: product.name,
        type: "Purchase / Restock",
        quantity,
        unitCost: cost,
        note: ($("#restockSupplier")?.value || "").trim() || "Supplier not specified"
    });

    write(STORAGE.products, products);
    write(STORAGE.movements, movements);

    $("#restockForm").reset();

    const warning = Number(product.sellingPrice) < Number(product.buyingPrice)
        ? " WARNING: your selling price is now below your average cost. Update the price."
        : "";

    setMessage(
        "#restockMessage",
        `${quantity} units added. New average unit cost: ${money(product.buyingPrice)}.${warning}`,
        !warning
    );

    refreshAll();
});

function renderInventory() {
    const products = getProducts().filter(product => product.active !== false);

    setText("#inventoryUnits", sum(products, product => product.quantity));
    setText("#inventoryCostTotal", money(sum(products, p => p.quantity * p.buyingPrice)));
    setText("#inventoryLowCount", products.filter(p => Number(p.quantity) <= Number(p.minimumStock)).length);

    const body = $("#inventoryTableBody");
    if (body) {
        body.innerHTML = products.length
            ? products.map(product => {
                const low = Number(product.quantity) <= Number(product.minimumStock);
                return `
                <tr>
                    <td>${safe(product.name)}</td>
                    <td>${product.quantity}</td>
                    <td>${money(product.buyingPrice)}</td>
                    <td>${money(product.quantity * product.buyingPrice)}</td>
                    <td>${product.minimumStock}</td>
                    <td class="${low ? "stock-low" : "stock-good"}">${low ? "Low stock" : "Healthy"}</td>
                </tr>`;
            }).join("")
            : emptyRow(6, "No products registered.");
    }

    const movementBody = $("#movementTableBody");
    if (movementBody) {
        const movements = getMovements().slice(0, 100);
        movementBody.innerHTML = movements.length
            ? movements.map(movement => `
                <tr>
                    <td>${dateText(movement.date)}</td>
                    <td>${safe(movement.productName)}</td>
                    <td>${safe(movement.type)}</td>
                    <td>${movement.quantity > 0 ? "+" : ""}${movement.quantity}</td>
                    <td>${money(movement.unitCost)}</td>
                    <td>${safe(movement.note || "—")}</td>
                </tr>`).join("")
            : emptyRow(6, "No stock movements recorded.");
    }
}


// ==========================================
// 7. CUSTOMER MANAGEMENT
// ==========================================

on("#customerForm", "submit", event => {
    event.preventDefault();

    const name = $("#customerName").value.trim();
    if (!name) return;

    const customers = getCustomers();
    customers.push({
        id: uid(),
        name,
        phone: $("#customerPhone").value.trim(),
        email: $("#customerEmail").value.trim(),
        createdAt: new Date().toISOString()
    });

    write(STORAGE.customers, customers);
    $("#customerForm").reset();
    setMessage("#customerMessage", "Customer saved.", true);
    renderCustomers();
    loadPOSOptions();
});

on("#searchCustomer", "input", renderCustomers);

function renderCustomers() {
    const body = $("#customerTableBody");
    if (!body) return;

    const query = ($("#searchCustomer")?.value || "").toLowerCase();
    const sales = getSales();

    const customers = getCustomers().filter(customer =>
        `${customer.name} ${customer.phone} ${customer.email}`.toLowerCase().includes(query)
    );

    body.innerHTML = customers.length
        ? customers.map(customer => {
            const purchases = sales.filter(sale => String(sale.customerId) === String(customer.id));
            const owed = sum(purchases, saleOutstanding);
            return `
            <tr>
                <td>${safe(customer.name)}${owed > 0 ? ` <small class="stock-low">(owes ${money(owed)})</small>` : ""}</td>
                <td>${safe(customer.phone || "—")}</td>
                <td>${safe(customer.email || "—")}</td>
                <td>${purchases.length}</td>
                <td>${money(sum(purchases, saleRevenue))}</td>
                <td><button class="delete-btn" data-delete-customer="${safe(customer.id)}">Delete</button></td>
            </tr>`;
        }).join("")
        : emptyRow(6, "No customers found.");
}

on("#customerTableBody", "click", event => {
    const button = event.target.closest("[data-delete-customer]");
    if (!button) return;

    const owed = sum(
        getSales().filter(sale => String(sale.customerId) === button.dataset.deleteCustomer),
        saleOutstanding
    );
    const warning = owed > 0
        ? `This customer still owes ${money(owed)}. Deleting the record does not cancel the debt. Continue?`
        : "Delete this customer record?";
    if (!confirm(warning)) return;

    write(STORAGE.customers, getCustomers().filter(c => String(c.id) !== button.dataset.deleteCustomer));
    renderCustomers();
    loadPOSOptions();
});


// ==========================================
// 8. EMPLOYEE MANAGEMENT
// ==========================================

on("#employeeForm", "submit", event => {
    event.preventDefault();

    const name = $("#employeeName").value.trim();
    if (!name) {
        setMessage("#employeeMessage", "Enter the employee's name.");
        return;
    }

    const employees = getEmployees();
    employees.push({
        id: uid(),
        name,
        role: $("#employeeRole").value,
        phone: $("#employeePhone").value.trim(),
        startDate: $("#employeeStartDate").value
    });

    write(STORAGE.employees, employees);
    $("#employeeForm").reset();
    setMessage("#employeeMessage", "Employee saved.", true);
    renderEmployees();
});

function renderEmployees() {
    const body = $("#employeeTableBody");
    if (!body) return;

    const employees = getEmployees();

    body.innerHTML = employees.length
        ? employees.map(employee => `
            <tr>
                <td>${safe(employee.name)}</td>
                <td>${safe(employee.role)}</td>
                <td>${safe(employee.phone || "—")}</td>
                <td>${safe(employee.startDate || "—")}</td>
                <td><button class="delete-btn" data-delete-employee="${safe(employee.id)}">Delete</button></td>
            </tr>`).join("")
        : emptyRow(5, "No employees registered.");
}

// FIX: this listener was registered twice, which asked for confirmation twice.
on("#employeeTableBody", "click", event => {
    const button = event.target.closest("[data-delete-employee]");
    if (!button) return;
    if (!confirm("Delete this employee record?")) return;

    write(STORAGE.employees, getEmployees().filter(e => String(e.id) !== button.dataset.deleteEmployee));
    renderEmployees();
});


// ==========================================
// 9. EXPENSE MANAGEMENT
// ==========================================

on("#expenseForm", "submit", event => {
    event.preventDefault();

    const amount = Number($("#expenseAmount").value);
    const date = $("#expenseDate").value;
    const description = $("#expenseDescription").value.trim();

    if (!(amount > 0) || !date || !description) {
        setMessage("#expenseMessage", "Enter a description, a valid amount and a date.");
        return;
    }

    const expenses = getExpenses();
    expenses.unshift({
        id: uid(),
        description,
        category: $("#expenseCategory").value,
        amount,
        date,
        createdAt: new Date().toISOString()
    });

    write(STORAGE.expenses, expenses);
    $("#expenseForm").reset();
    $("#expenseDate").value = todayISO();
    setMessage("#expenseMessage", "Expense saved.", true);

    renderExpenses();
    renderDashboard();
    runReport();
});

function renderExpenses() {
    const expenses = getExpenses();
    const month = todayISO().slice(0, 7);

    setText("#expenseMonthTotal", money(sum(expenses.filter(e => monthOf(e.date) === month), e => e.amount)));
    setText("#expenseAllTotal", money(sum(expenses, e => e.amount)));
    setText("#expenseRecordCount", expenses.length);

    const body = $("#expenseTableBody");
    if (!body) return;

    body.innerHTML = expenses.length
        ? expenses.map(expense => `
            <tr>
                <td>${safe(expense.date)}</td>
                <td>${safe(expense.description)}</td>
                <td>${safe(expense.category)}</td>
                <td>${money(expense.amount)}</td>
                <td><button class="delete-btn" data-delete-expense="${safe(expense.id)}">Delete</button></td>
            </tr>`).join("")
        : emptyRow(5, "No expenses recorded.");
}

on("#expenseTableBody", "click", event => {
    const button = event.target.closest("[data-delete-expense]");
    if (!button) return;
    if (!confirm("Delete this expense record?")) return;

    write(STORAGE.expenses, getExpenses().filter(e => String(e.id) !== button.dataset.deleteExpense));
    renderExpenses();
    renderDashboard();
    runReport();
});


// ==========================================
// 10. DASHBOARD + WEEKLY CHART
// ==========================================

let weeklyChart = null;

function renderDashboard() {
    const sales = getSales();
    const products = getProducts().filter(product => product.active !== false);
    const expenses = getExpenses();
    const today = todayISO();
    const month = today.slice(0, 7);

    const todaysSales = sales.filter(sale => isSameDay(sale.date, today));

    setText("#todaySalesAmount", money(sum(todaysSales, saleRevenue)));
    setText("#todayProfitAmount", money(sum(todaysSales, saleProfit)));
    setText("#productsInStock", sum(products, product => product.quantity));

    const lowStock = products.filter(p => Number(p.quantity) <= Number(p.minimumStock));
    setText("#lowStockItems", lowStock.length);

    const monthlyGrossProfit = sum(sales.filter(s => monthOf(s.date) === month), saleProfit);
    const monthlyExpenseTotal = sum(expenses.filter(e => monthOf(e.date) === month), e => e.amount);
    const netProfit = monthlyGrossProfit - monthlyExpenseTotal;

    setText("#monthNetProfit", money(netProfit));
    $("#monthNetProfit")?.classList.toggle("negative", netProfit < 0);
    setText("#monthExpenses", money(monthlyExpenseTotal));

    setText("#todayDate", new Date().toLocaleDateString(undefined, {
        weekday: "long", day: "numeric", month: "short", year: "numeric"
    }));

    const lowStockContainer = $("#dashboardLowStock");
    if (lowStockContainer) {
        lowStockContainer.innerHTML = lowStock.length
            ? lowStock.map(product => `
                <div class="list-row">
                    <span>${safe(product.name)}</span>
                    <strong class="stock-low">${product.quantity} left</strong>
                </div>`).join("")
            : "No low-stock products.";
    }

    const recentContainer = $("#dashboardRecentSales");
    if (recentContainer) {
        const recentSales = sales.slice(0, 5);
        recentContainer.innerHTML = recentSales.length
            ? recentSales.map(sale => `
                <div class="list-row">
                    <span>${safe(sale.customerName || "Walk-in")}<br><small>${dateText(sale.date)}</small></span>
                    <strong>${money(saleRevenue(sale))}</strong>
                </div>`).join("")
            : "No sales recorded yet.";
    }

    renderWeeklyChart();
    renderBusinessHealth();
}

function renderWeeklyChart() {
    const canvas = $("#weeklySalesChart");
    const fallback = $("#chartFallback");
    if (!canvas) return;

    if (typeof Chart === "undefined") {
        fallback?.classList.remove("hidden");
        return;
    }
    fallback?.classList.add("hidden");

    const labels = [];
    const revenue = [];
    const profit = [];
    const sales = getSales();

    for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        const key = localDateKey(date);

        labels.push(date.toLocaleDateString(undefined, { weekday: "short" }));

        const daily = sales.filter(sale => isSameDay(sale.date, key));
        revenue.push(sum(daily, saleRevenue));
        profit.push(sum(daily, saleProfit));
    }

    if (weeklyChart) weeklyChart.destroy();

    // FIX: the original had a duplicated, unclosed "data: { labels, data: {" block (syntax error).
    weeklyChart = new Chart(canvas, {
        type: "bar",
        data: {
            labels,
            datasets: [
                { label: "Revenue", data: revenue, backgroundColor: "#2563eb" },
                { label: "Gross Profit", data: profit, backgroundColor: "#16a34a" }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: "bottom" } },
            scales: { y: { beginAtZero: true } }
        }
    });
}


// ==========================================
// 11. BUSINESS HEALTH CHECK (financial insight engine)
// ==========================================

function ensureBusinessHealthPanel() {
    if ($("#businessHealthPanel")) return;
    const dashboard = $("#dashboard");
    if (!dashboard) return;

    const panel = document.createElement("section");
    panel.id = "businessHealthPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `
        <div class="chart-header">
            <div><h2>Business Health Check</h2><p>Insights based on the records in ShopWeb.</p></div>
            <span class="chart-period">Live analysis</span>
        </div>
        <div id="businessHealthInsights" class="simple-list"></div>`;

    const cards = dashboard.querySelector(".dashboard-cards");
    if (cards) cards.insertAdjacentElement("afterend", panel);
    else dashboard.prepend(panel);
}

function analyzeBusiness() {
    const today = new Date();
    const month = todayISO().slice(0, 7);
    const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
    const dayOfMonth = today.getDate();

    const products = getProducts().filter(p => p.active !== false);
    const sales = getSales();
    const expenses = getExpenses();
    const movements = getMovements();

    const monthSales = sales.filter(s => monthOf(s.date) === month);
    const monthExpenses = expenses.filter(e => monthOf(e.date) === month);

    const revenue = sum(monthSales, saleRevenue);
    const gross = sum(monthSales, saleProfit);
    const expenseTotal = sum(monthExpenses, e => e.amount);
    const net = gross - expenseTotal;
    const grossMargin = revenue > 0 ? gross / revenue * 100 : 0;

    // Cash-basis view for the month.
    const cashIn = sum(cashEvents(sales).filter(e => monthOf(e.date) === month), e => e.amount);
    const stockBought = sum(
        movements.filter(m => m.type === "Purchase / Restock" && monthOf(m.date) === month),
        m => Number(m.quantity) * Number(m.unitCost)
    );

    // Receivables.
    const owing = sales.filter(s => saleOutstanding(s) > 0);
    const outstanding = sum(owing, saleOutstanding);
    const overdue = sum(owing.filter(s => (Date.now() - new Date(s.date).getTime()) / 86400000 > 30), saleOutstanding);

    // Product analysis.
    const lowStock = products.filter(p => Number(p.quantity) <= Number(p.minimumStock));
    const lossMaking = products.filter(p => Number(p.sellingPrice) < Number(p.buyingPrice));
    const thinMargin = products.filter(p => {
        const price = Number(p.sellingPrice);
        return price >= Number(p.buyingPrice) && price > 0 && (price - Number(p.buyingPrice)) / price * 100 < 10;
    });

    // Last sale date per product, for dead-stock detection.
    const lastSold = {};
    sales.forEach(sale => (sale.items || []).forEach(item => {
        const time = new Date(sale.date).getTime();
        if (!lastSold[item.productId] || time > lastSold[item.productId]) lastSold[item.productId] = time;
    }));
    const deadStock = products
        .filter(p => Number(p.quantity) > 0)
        .filter(p => {
            const created = new Date(p.createdAt || 0).getTime();
            const reference = lastSold[p.id] || created;
            return (Date.now() - reference) / 86400000 > 30;
        })
        .map(p => ({ name: p.name, value: Number(p.quantity) * Number(p.buyingPrice) }))
        .sort((a, b) => b.value - a.value);

    // Profit by product this month.
    const profitByProduct = {};
    monthSales.forEach(sale => (sale.items || []).forEach(item => {
        const name = item.productName || item.name || "Item";
        profitByProduct[name] = (profitByProduct[name] || 0) + (itemRevenue(item) - itemCost(item));
    }));
    const ranked = Object.entries(profitByProduct).sort((a, b) => b[1] - a[1]);

    const inventoryValue = sum(products, p => Number(p.quantity) * Number(p.buyingPrice));

    return {
        monthSales, monthExpenses, revenue, gross, expenseTotal, net, grossMargin,
        cashIn, stockBought, owing, outstanding, overdue,
        lowStock, lossMaking, thinMargin, deadStock, ranked, inventoryValue,
        products, sales, expenses, daysInMonth, dayOfMonth
    };
}

function renderBusinessHealth() {
    ensureBusinessHealthPanel();
    const container = $("#businessHealthInsights");
    if (!container) return;

    const a = analyzeBusiness();
    const insights = [];

    if (!a.sales.length && !a.expenses.length && !a.products.length) {
        insights.push({
            type: "info",
            title: "Let's get started",
            detail: "Register your first product with its buying cost and selling price, record your monthly expenses (rent, wages, electricity), then process a sale. Your profit-and-loss insights will appear here."
        });
    } else {
        // 1. Profit or loss verdict
        insights.push({
            type: a.net >= 0 ? "good" : "warning",
            title: a.net >= 0 ? "You are making a profit this month (on recorded figures)" : "You are running at a loss this month (on recorded figures)",
            detail: `Gross profit ${money(a.gross)} − expenses ${money(a.expenseTotal)} = net ${money(a.net)}.` +
                (a.revenue > 0 ? ` Net margin: ${pct(a.net / a.revenue * 100)}.` : "")
        });

        // 2. Break-even progress
        if (a.expenseTotal > 0 && a.grossMargin > 0) {
            const breakEvenSales = a.expenseTotal / (a.grossMargin / 100);
            const progress = a.revenue / breakEvenSales * 100;
            const perDay = breakEvenSales / a.daysInMonth;
            insights.push({
                type: progress >= 100 ? "good" : "info",
                title: "Break-even sales this month",
                detail: `At your current gross margin of ${pct(a.grossMargin)}, you need about ${money(breakEvenSales)} in sales to cover ${money(a.expenseTotal)} of expenses (roughly ${money(perDay)} per day). You have reached ${pct(Math.min(progress, 999))} of that.`
            });
        } else if (a.expenseTotal > 0 && a.revenue === 0) {
            insights.push({
                type: "warning",
                title: "Expenses recorded but no sales yet",
                detail: `You have recorded ${money(a.expenseTotal)} of expenses this month with no sales. Every shilling of expense must be covered by gross profit.`
            });
        }

        // 3. Expense burden
        if (a.revenue > 0 && a.expenseTotal > a.gross) {
            insights.push({
                type: "warning",
                title: "Expenses are larger than gross profit",
                detail: `Expenses exceed gross profit by ${money(a.expenseTotal - a.gross)}. Options: raise prices on low-margin items, cut or renegotiate costs, or increase sales volume of your best-margin products.`
            });
        } else if (a.revenue > 0 && a.expenseTotal / a.revenue > 0.25) {
            insights.push({
                type: "info",
                title: "Running costs are a heavy share of sales",
                detail: `Expenses are ${pct(a.expenseTotal / a.revenue * 100)} of sales revenue. Review the biggest expense categories for savings.`
            });
        }

        // 4. Profit on paper vs cash
        if (a.sales.length) {
            const cashNet = a.cashIn - a.expenseTotal - a.stockBought;
            insights.push({
                type: cashNet >= 0 ? "info" : "warning",
                title: "Cash view this month",
                detail: `Cash collected ${money(a.cashIn)} − expenses ${money(a.expenseTotal)} − stock purchases ${money(a.stockBought)} = ${money(cashNet)}. Profit and cash differ because of unpaid credit sales and stock bought but not yet sold. (This assumes stock and expenses are paid in cash and excludes opening cash and owner withdrawals.)`
            });
        }

        // 5. Credit exposure
        if (a.outstanding > 0) {
            insights.push({
                type: a.overdue > 0 ? "warning" : "info",
                title: "Money owed to you",
                detail: `${a.owing.length} credit sale(s) have ${money(a.outstanding)} outstanding` +
                    (a.overdue > 0 ? `, of which ${money(a.overdue)} is more than 30 days old. Chase old debts first and stop new credit to late payers.` : ".") +
                    " This is profit on paper, not cash in your hand."
            });
        }

        // 6. Pricing problems
        if (a.lossMaking.length) {
            insights.push({
                type: "warning",
                title: "Products priced below cost",
                detail: a.lossMaking.map(p => `${p.name}: ${money(Number(p.sellingPrice) - Number(p.buyingPrice))} per unit`).join(" • ")
            });
        }
        if (a.thinMargin.length) {
            insights.push({
                type: "info",
                title: "Very thin margins (under 10%)",
                detail: a.thinMargin.slice(0, 5).map(p =>
                    `${p.name}: ${pct((Number(p.sellingPrice) - Number(p.buyingPrice)) / Number(p.sellingPrice) * 100)}`
                ).join(" • ") + ". Small cost increases or discounts can turn these into losses."
            });
        }

        // 7. Best earners
        if (a.ranked.length) {
            insights.push({
                type: "good",
                title: "Your top profit earners this month",
                detail: a.ranked.slice(0, 3).map(([name, value]) => `${name}: ${money(value)}`).join(" • ") + ". Never run out of these."
            });
        }

        // 8. Stock health
        if (a.lowStock.length) {
            insights.push({
                type: "warning",
                title: `${a.lowStock.length} product(s) need restocking`,
                detail: a.lowStock.slice(0, 5).map(p => `${p.name} (${p.quantity} left; minimum ${p.minimumStock})`).join(" • ")
            });
        } else if (a.products.length) {
            insights.push({ type: "good", title: "Stock levels", detail: "No products are at or below their minimum stock level." });
        }

        if (a.deadStock.length) {
            const tied = sum(a.deadStock, d => d.value);
            insights.push({
                type: "warning",
                title: "Slow-moving stock is tying up cash",
                detail: `${money(tied)} sits in items with no sale for 30+ days: ` +
                    a.deadStock.slice(0, 4).map(d => `${d.name} (${money(d.value)})`).join(" • ") +
                    ". Consider a small discount or bundle to turn them back into cash, and avoid reordering."
            });
        }

        if (a.inventoryValue > 0 && a.revenue > 0 && a.inventoryValue > a.revenue * 2) {
            insights.push({
                type: "info",
                title: "Large stock compared with sales",
                detail: `Your stock at cost (${money(a.inventoryValue)}) is more than twice this month's sales. Over-buying locks up cash you may need for rent and suppliers.`
            });
        }

        if (!a.revenue && a.products.length) {
            insights.push({
                type: "info",
                title: "No sales recorded this month",
                detail: "You have products but no sales this month. Make sure every sale is recorded or the profit figure will be wrong."
            });
        }
    }

    container.innerHTML = insights.map(item => `
        <div class="list-row health-row health-${item.type}">
            <div><strong>${safe(item.title)}</strong><div class="muted">${safe(item.detail)}</div></div>
        </div>`).join("");
}


// ==========================================
// 12. BUSINESS REPORTS + CSV EXPORT
// ==========================================

function selectedReportData() {
    const start = $("#reportStart")?.value || "";
    const end = $("#reportEnd")?.value || "";

    const sales = getSales().filter(sale => isBetween(sale.date, start, end));
    const expenses = getExpenses().filter(expense => isBetween(expense.date, start, end));

    const revenue = sum(sales, saleRevenue);
    const cogs = sum(sales, saleCost);
    const gross = sum(sales, saleProfit);
    const expense = sum(expenses, item => item.amount);
    const net = gross - expense;
    const margin = revenue > 0 ? net / revenue * 100 : 0;
    const outstanding = sum(sales, saleOutstanding);

    return { sales, expenses, revenue, cogs, gross, expense, net, margin, outstanding };
}

function runReport() {
    const data = selectedReportData();

    setText("#reportRevenue", money(data.revenue));
    setText("#reportCOGS", money(data.cogs));
    setText("#reportGrossProfit", money(data.gross));
    setText("#reportExpenses", money(data.expense));
    setText("#reportNetProfit", money(data.net));

    const netElement = $("#reportNetProfit");
    if (netElement) {
        netElement.classList.toggle("negative", data.net < 0);
        netElement.classList.toggle("positive", data.net > 0);
    }

    setText("#reportNetMargin", `${data.margin.toFixed(2)}%`);

    const verdict = data.net > 0 ? "a net PROFIT" : data.net < 0 ? "a net LOSS" : "break-even";
    setText("#reportExplanation",
        `Revenue of ${money(data.revenue)} less cost of goods sold ${money(data.cogs)} gives gross profit of ${money(data.gross)}. ` +
        `After operating expenses of ${money(data.expense)}, the recorded result is ${verdict} of ${money(Math.abs(data.net))}. ` +
        `Net margin is net profit divided by sales revenue. ` +
        (data.outstanding > 0 ? `Note: ${money(data.outstanding)} of these sales is still unpaid credit and is not yet cash. ` : "") +
        `This report only includes information recorded in ShopWeb.`
    );

    const body = $("#reportSalesBody");
    if (!body) return;

    body.innerHTML = data.sales.length
        ? data.sales.map(sale => `
            <tr>
                <td>${safe(String(sale.id).slice(-10))}</td>
                <td>${dateText(sale.date)}</td>
                <td>${safe(sale.customerName || "Walk-in")}</td>
                <td>${money(saleRevenue(sale))}</td>
                <td>${money(saleCost(sale))}</td>
                <td>${money(saleProfit(sale))}</td>
            </tr>`).join("")
        : emptyRow(6, "No sales in this date range.");
}

on("#runReportBtn", "click", runReport);

on("#allTimeReportBtn", "click", () => {
    $("#reportStart").value = "";
    $("#reportEnd").value = "";
    runReport();
});

function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    // FIX: revoking immediately can cancel the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadCSV(filename, rows) {
    const csv = rows.map(row => row.map(value => {
        let text = String(value ?? "");
        /* FIX: only neutralise formulas in TEXT cells. The old check also prefixed
           negative numbers (e.g. -500 became '-500) and corrupted the loss figures. */
        if (typeof value === "string" && /^[\s]*[=+\-@]/.test(text)) text = "'" + text;
        return `"${text.replace(/"/g, '""')}"`;
    }).join(",")).join("\r\n");

    downloadBlob(filename, new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }));
}

on("#exportReportBtn", "click", () => {
    const data = selectedReportData();

    const rows = [
        ["Sale ID", "Date", "Customer", "Revenue", "COGS", "Gross Profit"],
        ...data.sales.map(sale => [
            sale.id, sale.date, sale.customerName || "Walk-in",
            saleRevenue(sale), saleCost(sale), saleProfit(sale)
        ]),
        [],
        ["Financial Summary", "Amount"],
        ["Revenue", data.revenue],
        ["Cost of Goods Sold", data.cogs],
        ["Gross Profit", data.gross],
        ["Operating Expenses", data.expense],
        ["Net Profit / Loss", data.net],
        ["Net Profit Margin (%)", data.margin.toFixed(2)],
        ["Unpaid credit in these sales", data.outstanding]
    ];

    downloadCSV("shopweb-report.csv", rows);
});


// ==========================================
// 13. SETTINGS + BACKUP / RESTORE
// ==========================================

function loadSettingsForm() {
    const settings = getSettings();
    if ($("#shopName")) $("#shopName").value = settings.shopName || "";
    if ($("#shopPhone")) $("#shopPhone").value = settings.shopPhone || "";
    if ($("#shopLocation")) $("#shopLocation").value = settings.shopLocation || "";
    if ($("#currency")) $("#currency").value = settings.currency || "KSh";
}

on("#settingsForm", "submit", event => {
    event.preventDefault();

    const settings = {
        shopName: $("#shopName").value.trim(),
        shopPhone: $("#shopPhone").value.trim(),
        shopLocation: $("#shopLocation").value.trim(),
        currency: $("#currency").value
    };

    write(STORAGE.settings, settings);
    setText("#headerShopName", settings.shopName || "My Shop");
    setMessage("#settingsMessage", "Settings saved successfully.", true);
    refreshAll();
});

on("#backupDataBtn", "click", () => {
    const backup = {
        exportedAt: new Date().toISOString(),
        products: getProducts(),
        sales: getSales(),
        movements: getMovements(),
        customers: getCustomers(),
        employees: getEmployees(),
        expenses: getExpenses(),
        settings: getSettings()
    };

    downloadBlob(
        `shopweb-backup-${todayISO()}.json`,
        new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" })
    );
});

// Restore control is created automatically on the Settings page.
function ensureRestoreControl() {
    if ($("#restoreDataPanel")) return;
    const host = $("#settings");
    if (!host) return;

    const panel = document.createElement("div");
    panel.id = "restoreDataPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `
        <h2>Restore from backup</h2>
        <p class="muted">Choose a ShopWeb backup (.json) file. This REPLACES the data currently in this browser.</p>
        <input type="file" id="restoreFile" accept="application/json,.json">
        <p id="restoreMessage" class="muted"></p>`;
    host.appendChild(panel);

    $("#restoreFile").addEventListener("change", event => {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            try {
                const data = JSON.parse(reader.result);
                const keys = ["products", "sales", "movements", "customers", "employees", "expenses"];
                if (!keys.every(key => Array.isArray(data[key] ?? []))) throw new Error("Invalid structure");
                if (!confirm("Replace ALL current ShopWeb data with this backup?")) return;

                keys.forEach(key => write(STORAGE[key], data[key] || []));
                if (data.settings && typeof data.settings === "object") write(STORAGE.settings, data.settings);

                setText("#headerShopName", getSettings().shopName || "My Shop");
                refreshAll();
                loadSettingsForm();
                setMessage("#restoreMessage", "Backup restored successfully.", true);
            } catch (error) {
                setMessage("#restoreMessage", "That file is not a valid ShopWeb backup.");
            }
        };
        reader.readAsText(file);
        event.target.value = "";
    });
}


// ==========================================
// 14. FINANCIAL KNOWLEDGE CENTRE
// ==========================================

const financeCategories = ["All", "Sales", "Costs", "Profit", "Pricing", "Cash", "Credit", "Stock", "Planning", "Tax", "Habits"];

const financialTopics = [
    { category: "Sales", title: "Revenue", body: "Revenue is the value of goods sold during a period. It is not the same as cash collected: a credit sale raises recorded sales while the customer still owes you.", formula: "Revenue = sum of selling price × quantity sold", example: "12 packets sold at KSh 150 each: revenue = 12 × 150 = KSh 1,800." },
    { category: "Costs", title: "Cost of Goods Sold (COGS)", body: "COGS is the cost of the products you actually sold. Stock still on the shelf is an asset (inventory), not yet a cost.", formula: "COGS = unit cost × quantity sold", example: "Those 12 packets cost KSh 105 each: COGS = 12 × 105 = KSh 1,260." },
    { category: "Costs", title: "Fixed vs variable costs", body: "Variable costs rise with each sale (stock, packaging, transaction fees). Fixed costs stay the same whether you sell little or a lot (rent, licences, salaries). Knowing which is which tells you how much you must sell just to stay open.", formula: "Total cost = Fixed costs + (Variable cost per unit × units sold)", example: "Rent KSh 10,000 is fixed. A KSh 105 packet is variable. Selling 100 packets costs 10,000 + 10,500 = KSh 20,500." },
    { category: "Costs", title: "Operating expenses", body: "These are the costs of running the shop: rent, electricity, internet, wages, security, transport, licences. Record them separately from stock purchases so you do not count inventory as an immediate expense.", formula: "Net profit = Gross profit − Operating expenses", example: "Gross profit KSh 35,000 − expenses KSh 22,000 = net profit KSh 13,000." },
    { category: "Profit", title: "Gross profit", body: "What is left from sales after the direct cost of goods sold. It has not yet paid for rent, wages or electricity.", formula: "Gross profit = Revenue − COGS", example: "KSh 1,800 − KSh 1,260 = KSh 540 gross profit." },
    { category: "Profit", title: "Net profit or loss", body: "Net profit is what remains after all operating expenses. If it is negative you made a loss: the shop spent more than it earned. Check it every month, not only at year end.", formula: "Net profit = Gross profit − Operating expenses", example: "Gross profit KSh 9,000 − expenses KSh 12,000 = loss of KSh 3,000." },
    { category: "Profit", title: "Pay yourself (owner's drawings)", body: "Many small shops think everything left in the till is profit. If you take money for yourself, record it. A shop should pay the owner a planned amount, and the rest of the profit should be left to grow stock and cover bad months.", formula: "Retained profit = Net profit − Owner's drawings", example: "Net profit KSh 13,000, you draw KSh 8,000: KSh 5,000 stays in the business." },
    { category: "Pricing", title: "Profit margin", body: "Margin is gross profit as a percentage of the selling price: how much of each shilling of sales is left after the product cost.", formula: "Gross margin (%) = (Gross profit ÷ Revenue) × 100", example: "Sell at KSh 150, cost KSh 105: profit KSh 45. Margin = 45 ÷ 150 × 100 = 30%." },
    { category: "Pricing", title: "Markup", body: "Markup is profit as a percentage of cost. Margin and markup are different: a 50% markup is only a 33% margin. Do not mix them up when setting prices.", formula: "Markup (%) = (Gross profit ÷ Cost) × 100", example: "KSh 105 cost sold at KSh 150: markup = 45 ÷ 105 × 100 ≈ 42.86%." },
    { category: "Pricing", title: "Pricing for a target margin", body: "Work backwards from the margin you need to cover your expenses. Dividing cost by (1 − margin) gives the price. Adding a percentage to cost gives a lower margin than people expect.", formula: "Price = Cost ÷ (1 − target margin)", example: "Cost KSh 105, target margin 30%: price = 105 ÷ 0.70 = KSh 150." },
    { category: "Pricing", title: "The real cost of discounts", body: "A discount comes straight out of profit, not out of revenue. On a thin margin, a small discount removes a large share of your profit, so you must sell far more units to make up for it.", formula: "New profit = (Price × (1 − discount)) − Cost", example: "Price 150, cost 105, profit 45. A 10% discount gives price 135 and profit 30, so profit falls by one third." },
    { category: "Cash", title: "Cash flow", body: "Cash flow tracks money actually entering and leaving. It differs from profit: unpaid credit sales are not cash, and stock purchases use cash while the goods are still unsold.", formula: "Closing cash = Opening cash + Cash in − Cash out", example: "8,000 + 20,000 − 17,500 = KSh 10,500." },
    { category: "Cash", title: "Profit is not cash", body: "A shop can show a profit and still run out of money to pay suppliers and rent. Common causes: customers owing you, too much stock, or the owner taking cash. Watch cash and profit together.", formula: "Cash movement ≈ Cash sales + Collections − Expenses − Stock purchases − Drawings", example: "Profit KSh 15,000, but KSh 12,000 is unpaid credit and KSh 8,000 went on new stock: cash actually fell." },
    { category: "Cash", title: "Separate business and personal money", body: "Use a separate till, M-Pesa line or account for the shop. When money is mixed you cannot tell whether the shop makes money. Pay yourself a fixed amount instead of taking cash whenever you need it.", formula: "Business money in − business money out = business cash", example: "Paying your child's school fees from the till without recording it makes the shop look worse than it is, or hides a real loss." },
    { category: "Cash", title: "Emergency buffer", body: "Keep a reserve to survive slow weeks, theft, or a supplier price rise. A common target is one to three months of fixed costs set aside, built gradually from profit.", formula: "Target buffer = Monthly fixed costs × months of cover", example: "Fixed costs KSh 22,000 × 2 months = KSh 44,000 target buffer." },
    { category: "Credit", title: "Credit sales and receivables", body: "A credit sale is a sale paid for later. The unpaid balance is a receivable, not cash. Record the customer, amount, payments and balance, and follow up regularly.", formula: "Outstanding balance = Credit sale − Payments received", example: "KSh 4,500 on credit, KSh 1,500 paid: KSh 3,000 still owed." },
    { category: "Credit", title: "Bad debts and credit limits", body: "Some credit is never repaid. Before giving credit, decide a limit per customer, know where they live or work, and stop new credit while an old debt is overdue. Unrecoverable debts are a real loss.", formula: "Loss from bad debt = Amount that will never be collected", example: "KSh 20,000 owed, KSh 3,000 never paid: your real profit is KSh 3,000 lower than the books showed." },
    { category: "Stock", title: "Inventory valuation", body: "Inventory value is the cost of stock you still hold. ShopWeb uses units on hand × average buying cost. Damaged, expired or stolen stock should be written off.", formula: "Inventory value = Units on hand × Average unit cost", example: "40 units at KSh 80 average cost = KSh 3,200." },
    { category: "Stock", title: "Stock turnover", body: "Turnover shows how quickly stock is sold. Faster turnover means less cash tied up and less risk of expiry. Slow movers hurt cash flow even if each item has a good margin.", formula: "Turnover = COGS ÷ Average inventory value", example: "Monthly COGS KSh 60,000, average stock KSh 30,000: turnover is 2 times a month, so stock lasts about 15 days." },
    { category: "Stock", title: "Reorder point and safety stock", body: "Reorder before you run out. Lost sales from empty shelves are lost profit, and customers may move to another shop.", formula: "Reorder point = (Average daily sales × Supplier lead days) + Safety stock", example: "Sell 5 per day, supplier takes 4 days, safety stock 10: reorder at 5 × 4 + 10 = 30 units." },
    { category: "Stock", title: "Shrinkage (theft, damage, expiry)", body: "Stock that disappears is a cost you paid but never sold. Do a physical stock count monthly and compare it with ShopWeb. Differences point to theft, damage or unrecorded sales.", formula: "Shrinkage = System stock − Counted stock", example: "System says 50 units, you count 46: 4 units × KSh 80 cost = KSh 320 lost." },
    { category: "Planning", title: "Break-even point", body: "Break-even is the sales volume where gross profit exactly covers fixed costs. Below it you lose money. This simple version assumes one product with stable price and cost.", formula: "Break-even units = Fixed costs ÷ (Price − Variable cost per unit)", example: "Fixed 12,000, price 200, variable cost 140: contribution 60, so 200 units." },
    { category: "Planning", title: "Budgeting", body: "A budget is a plan for sales, stock purchases, expenses and cash needs. Compare actual results with the plan every month and investigate big differences.", formula: "Variance = Actual − Budget", example: "Electricity budget KSh 3,000, actual KSh 3,600: KSh 600 over budget." },
    { category: "Planning", title: "Seasonality", body: "Sales usually rise and fall through the year (school opening, festive season, harvest). Build up cash in strong months so you can buy stock and pay rent in weak months.", formula: "Seasonal reserve = Expected shortfall in slow months", example: "If January sales are KSh 15,000 below your costs, set aside that amount from December profit." },
    { category: "Tax", title: "Tax basics for small Kenyan shops", body: "In Kenya, small businesses with annual turnover between about KSh 1 million and KSh 25 million may pay Turnover Tax on gross sales, and VAT registration generally applies above KSh 5 million of taxable turnover. Rates and thresholds change, so confirm current rules with KRA or a licensed accountant. Keep sales and expense records because they support your returns.", formula: "Turnover tax = Gross sales × applicable rate", example: "Illustration only: KSh 100,000 gross sales × 1.5% = KSh 1,500. Check the current rate before relying on it." },
    { category: "Habits", title: "Record every day", body: "Profit figures are only as good as your records. Record every sale, expense and stock purchase the same day. Missing a few sales can make a profitable shop look like a loser, and the reverse.", formula: "Accurate decisions = Complete records", example: "Ten unrecorded KSh 200 sales a week hide KSh 8,000 of revenue in a month." },
    { category: "Habits", title: "Monthly money review", body: "Once a month: check net profit, unpaid credit, slow stock, low-margin items and cash. Fix one problem per month. Small corrections repeated every month grow the shop more than one big change a year.", formula: "Review = Profit + Cash + Credit + Stock", example: "Use the Business Health Check on the Dashboard as your monthly checklist." }
];

let activeFinanceCategory = "All";

function renderFinancialKnowledge() {
    const page = ensurePage("FinancialKnowledge");
    if (!page) return;

    page.innerHTML = `
        <div class="page-heading"><div><h1>Financial Knowledge Centre</h1><p>Practical finance lessons for running a small Kenyan shop.</p></div></div>
        <div class="panel" style="margin-bottom:18px">
            <h2>Learn the numbers behind your shop</h2>
            <p>Short lessons, shilling examples and calculators for pricing, profit, stock, credit and cash. They are learning tools; results depend on the figures you enter.</p>
            <input id="financeSearch" type="search" placeholder="Search revenue, margin, cash flow, stock..." aria-label="Search financial lessons" style="width:100%;max-width:520px;padding:12px;margin-top:10px">
            <div id="financeCategoryButtons" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
                ${financeCategories.map(c => `<button type="button" class="${c === activeFinanceCategory ? "primary-btn" : "secondary-btn"} finance-category" data-category="${c}">${c}</button>`).join("")}
            </div>
        </div>
        <div id="financeLessons" class="finance-lesson-grid"></div>
        <div class="panel section-gap">
            <h2>Shop finance calculators</h2>
            <p>Enter your own amounts. Calculators do not change your sales, products or reports.</p>
            <div class="finance-calculator-grid">
                <form id="marginCalculator" class="finance-calculator">
                    <h3>Margin and markup</h3>
                    <label>Unit buying cost<input id="fmCost" type="number" min="0" step="0.01" value="105" required></label>
                    <label>Unit selling price<input id="fmPrice" type="number" min="0" step="0.01" value="150" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="marginResult" class="finance-result" aria-live="polite">Enter cost and selling price.</div>
                </form>
                <form id="targetPriceCalculator" class="finance-calculator">
                    <h3>Price for a target margin</h3>
                    <label>Unit buying cost<input id="tpCost" type="number" min="0" step="0.01" value="105" required></label>
                    <label>Target margin (%)<input id="tpMargin" type="number" min="0" max="99" step="0.1" value="30" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="targetPriceResult" class="finance-result" aria-live="polite">Enter cost and target margin.</div>
                </form>
                <form id="breakEvenCalculator" class="finance-calculator">
                    <h3>Break-even units</h3>
                    <label>Fixed costs<input id="beFixed" type="number" min="0" step="0.01" value="12000" required></label>
                    <label>Selling price per unit<input id="bePrice" type="number" min="0" step="0.01" value="200" required></label>
                    <label>Variable cost per unit<input id="beVariable" type="number" min="0" step="0.01" value="140" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="breakEvenResult" class="finance-result" aria-live="polite">Enter your costs and price.</div>
                </form>
                <form id="cashFlowCalculator" class="finance-calculator">
                    <h3>Cash flow</h3>
                    <label>Opening cash<input id="cfOpening" type="number" step="0.01" value="8000" required></label>
                    <label>Cash received<input id="cfInflow" type="number" min="0" step="0.01" value="20000" required></label>
                    <label>Cash paid out<input id="cfOutflow" type="number" min="0" step="0.01" value="17500" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="cashFlowResult" class="finance-result" aria-live="polite">Enter opening cash and cash movements.</div>
                </form>
                <form id="netProfitCalculator" class="finance-calculator">
                    <h3>Net profit estimate</h3>
                    <label>Sales revenue<input id="npRevenue" type="number" min="0" step="0.01" value="50000" required></label>
                    <label>Cost of goods sold<input id="npCogs" type="number" min="0" step="0.01" value="32000" required></label>
                    <label>Operating expenses<input id="npExpenses" type="number" min="0" step="0.01" value="9000" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="netProfitResult" class="finance-result" aria-live="polite">Enter your business figures.</div>
                </form>
                <form id="reorderCalculator" class="finance-calculator">
                    <h3>Reorder point</h3>
                    <label>Average units sold per day<input id="roDaily" type="number" min="0" step="0.01" value="5" required></label>
                    <label>Supplier lead time (days)<input id="roLead" type="number" min="0" step="1" value="4" required></label>
                    <label>Safety stock (units)<input id="roSafety" type="number" min="0" step="1" value="10" required></label>
                    <button class="primary-btn" type="submit">Calculate</button>
                    <div id="reorderResult" class="finance-result" aria-live="polite">Enter your sales speed and lead time.</div>
                </form>
            </div>
        </div>
        <div class="panel section-gap">
            <h2>Your ShopWeb records this month</h2>
            <p>Calculated from the records saved in this browser. Not a substitute for full accounts.</p>
            <div class="finance-record-summary">
                <div><small>Recorded revenue</small><strong id="fkRevenue">—</strong></div>
                <div><small>Gross profit</small><strong id="fkGross">—</strong></div>
                <div><small>Expenses</small><strong id="fkExpenses">—</strong></div>
                <div><small>Net result</small><strong id="fkNet">—</strong></div>
            </div>
        </div>
        <p class="muted section-gap">Educational information only. ShopWeb stores records in this browser; it is not a full accounting, tax, audit or cash-reconciliation system.</p>`;

    renderFinancialLessons();
    renderFinancialRecordSummary();
    bindFinancialKnowledgeEvents();
}

function renderFinancialLessons() {
    const container = $("#financeLessons");
    if (!container) return;

    const query = ($("#financeSearch")?.value || "").trim().toLowerCase();

    const filtered = financialTopics.filter(topic => {
        const matchesCategory = activeFinanceCategory === "All" || topic.category === activeFinanceCategory;
        const matchesSearch = `${topic.title} ${topic.category} ${topic.body} ${topic.formula} ${topic.example}`.toLowerCase().includes(query);
        return matchesCategory && matchesSearch;
    });

    container.innerHTML = filtered.length
        ? filtered.map(topic => `
            <details class="panel finance-lesson">
                <summary><span class="finance-tag">${safe(topic.category)}</span><strong>${safe(topic.title)}</strong></summary>
                <p>${safe(topic.body)}</p>
                <div class="finance-formula"><strong>Formula:</strong> ${safe(topic.formula)}</div>
                <p class="finance-example"><strong>Example:</strong> ${safe(topic.example)}</p>
            </details>`).join("")
        : `<div class="panel">No lessons match that search.</div>`;
}

function renderFinancialRecordSummary() {
    const month = todayISO().slice(0, 7);
    const sales = getSales().filter(s => monthOf(s.date) === month);
    const expenses = getExpenses().filter(e => monthOf(e.date) === month);
    const revenue = sum(sales, saleRevenue);
    const gross = sum(sales, saleProfit);
    const expenseTotal = sum(expenses, e => e.amount);

    setText("#fkRevenue", money(revenue));
    setText("#fkGross", money(gross));
    setText("#fkExpenses", money(expenseTotal));
    setText("#fkNet", money(gross - expenseTotal));
}

/* FIX: the old version bound calculator listeners once, but re-rendering the page
   replaced the forms, so calculators stopped working on every later visit.
   These are delegated listeners on the persistent page element, bound exactly once. */
const financeCalculators = {
    marginCalculator() {
        const cost = Number($("#fmCost").value);
        const price = Number($("#fmPrice").value);
        const output = $("#marginResult");
        if (!(cost >= 0) || !(price > 0)) {
            output.textContent = "Enter a non-negative cost and a selling price above zero.";
            return;
        }
        const profit = price - cost;
        const margin = profit / price * 100;
        const markup = cost > 0 ? profit / cost * 100 : null;
        output.textContent = `Gross profit: ${money(profit)} per unit. Margin: ${margin.toFixed(2)}%. Markup: ${markup === null ? "not defined when cost is zero" : markup.toFixed(2) + "%"}.` +
            (profit < 0 ? " WARNING: you lose money on every unit." : "");
    },

    targetPriceCalculator() {
        const cost = Number($("#tpCost").value);
        const margin = Number($("#tpMargin").value);
        const output = $("#targetPriceResult");
        if (!(cost >= 0) || !(margin >= 0) || margin >= 100) {
            output.textContent = "Enter a cost and a margin between 0 and 99.";
            return;
        }
        const price = cost / (1 - margin / 100);
        output.textContent = `Charge at least ${money(price)} per unit to earn a ${margin}% margin (profit ${money(price - cost)} per unit).`;
    },

    breakEvenCalculator() {
        const fixed = Number($("#beFixed").value);
        const price = Number($("#bePrice").value);
        const variable = Number($("#beVariable").value);
        const output = $("#breakEvenResult");
        const contribution = price - variable;
        if ([fixed, price, variable].some(v => !Number.isFinite(v) || v < 0) || contribution <= 0) {
            output.textContent = "Selling price must be greater than variable cost, and all amounts must be non-negative.";
            return;
        }
        const units = fixed / contribution;
        output.textContent = `Contribution per unit: ${money(contribution)}. Break-even: ${units.toFixed(2)} units. Sell at least ${Math.ceil(units)} whole units to cover fixed costs (sales of about ${money(Math.ceil(units) * price)}).`;
    },

    cashFlowCalculator() {
        const opening = Number($("#cfOpening").value);
        const inflow = Number($("#cfInflow").value);
        const outflow = Number($("#cfOutflow").value);
        const output = $("#cashFlowResult");
        if ([opening, inflow, outflow].some(v => !Number.isFinite(v)) || inflow < 0 || outflow < 0) {
            output.textContent = "Enter valid figures. Inflows and outflows cannot be negative.";
            return;
        }
        const closing = opening + inflow - outflow;
        output.textContent = `Net cash movement: ${money(inflow - outflow)}. Estimated closing cash: ${money(closing)}.` +
            (closing < 0 ? " WARNING: you would run out of cash." : "");
    },

    netProfitCalculator() {
        const revenue = Number($("#npRevenue").value);
        const cogs = Number($("#npCogs").value);
        const expenses = Number($("#npExpenses").value);
        const output = $("#netProfitResult");
        if ([revenue, cogs, expenses].some(v => !Number.isFinite(v) || v < 0)) {
            output.textContent = "Enter non-negative amounts.";
            return;
        }
        // FIX: a COGS higher than revenue is a real (loss-making) case, so it is now allowed.
        const gross = revenue - cogs;
        const net = gross - expenses;
        output.textContent = `Gross profit: ${money(gross)}. Net ${net >= 0 ? "profit" : "loss"}: ${money(Math.abs(net))}.` +
            (revenue > 0 ? ` Net margin: ${(net / revenue * 100).toFixed(2)}%.` : "");
    },

    reorderCalculator() {
        const daily = Number($("#roDaily").value);
        const lead = Number($("#roLead").value);
        const safety = Number($("#roSafety").value);
        const output = $("#reorderResult");
        if ([daily, lead, safety].some(v => !Number.isFinite(v) || v < 0)) {
            output.textContent = "Enter non-negative numbers.";
            return;
        }
        const point = Math.ceil(daily * lead + safety);
        output.textContent = `Reorder when stock falls to ${point} units. That covers ${lead} day(s) of sales plus ${safety} units of safety stock.`;
    }
};

function bindFinancialKnowledgeEvents() {
    const page = $("#FinancialKnowledge");
    if (!page || page.dataset.eventsBound === "true") return;
    page.dataset.eventsBound = "true";

    page.addEventListener("input", event => {
        if (event.target.id === "financeSearch") renderFinancialLessons();
    });

    page.addEventListener("click", event => {
        const button = event.target.closest("[data-category]");
        if (!button) return;
        activeFinanceCategory = button.dataset.category;
        page.querySelectorAll(".finance-category").forEach(item => {
            item.classList.toggle("primary-btn", item === button);
            item.classList.toggle("secondary-btn", item !== button);
        });
        renderFinancialLessons();
    });

    page.addEventListener("submit", event => {
        event.preventDefault();
        const calculator = financeCalculators[event.target.id];
        if (calculator) calculator();
    });
}


// ==========================================
// 15. HELP CENTRE
// ==========================================

function renderHelpPage() {
    const page = ensurePage("Help");
    if (!page) return;

    page.innerHTML = `
        <div class="page-heading"><div><h1>ShopWeb Help Centre</h1><p>Guides for using the main parts of your shop management system.</p></div></div>
        <div class="panel help-panel">
            <h2>Getting started</h2>
            <ol>
                <li>Open Settings and enter your shop details.</li>
                <li>Register products in Products, with buying cost, selling price and opening quantity.</li>
                <li>Use Inventory to record later stock purchases.</li>
                <li>Use Point of Sale to complete sales. Credit sales need a registered customer.</li>
                <li>Record rent, electricity, wages, transport and other running costs in Expenses.</li>
                <li>Record customer payments under "Customer credit" on the Point of Sale page.</li>
                <li>Review the Dashboard's Business Health Check and Reports every month.</li>
            </ol>
        </div>
        <div class="panel section-gap help-panel">
            <h2>Understanding the numbers</h2>
            <p><strong>Sales revenue:</strong> money charged for goods sold, before considering whether a credit customer has paid.</p>
            <p><strong>COGS:</strong> the recorded cost of the products that were sold.</p>
            <p><strong>Gross profit:</strong> sales revenue minus COGS.</p>
            <p><strong>Net result:</strong> gross profit minus recorded operating expenses. Only as complete as the records entered.</p>
            <p><strong>Inventory value:</strong> the estimated cost of unsold stock. Stock purchases are not treated as operating expenses.</p>
            <p><strong>Cash view:</strong> money actually collected minus expenses and stock purchases. It can differ a lot from profit.</p>
        </div>
        <div class="panel section-gap help-panel">
            <h2>Important reminders</h2>
            <ul>
                <li>Use Inventory, not product editing, to change stock quantities.</li>
                <li>Record every stock purchase so average unit cost stays meaningful.</li>
                <li>Credit sales are not cash until the customer pays.</li>
                <li>Download a data backup regularly. Data is stored on this device only; you can restore a backup from Settings.</li>
                <li>Do not clear browser storage unless you have a backup.</li>
            </ul>
        </div>`;
}


// ==========================================
// 16. INITIALIZE SHOPWEB
// ==========================================

function initialize() {
    setText("#headerShopName", getSettings().shopName || "My Shop");
    if ($("#expenseDate")) $("#expenseDate").value = todayISO();

    ensureFinancialKnowledgeNav();
    bindNavigation();

    refreshAll();
    renderCart();
    renderEmployees();
    loadSettingsForm();

    // Restore the last selected page from the URL.
    const hash = location.hash.slice(1);
    if (hash && ensurePage(hash)) showPage(hash);
}

initialize();
