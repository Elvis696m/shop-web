/* ==========================================
   SHOPWEB MANAGEMENT SYSTEM
   Complete Frontend JavaScript
   Storage: localStorage
========================================== */

"use strict";

// ==========================================
// 1. STORAGE CONFIGURATION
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
    localStorage.setItem(key, JSON.stringify(value));
}

const cloudState = { ready: false, products: [], movements: [], sales: [], customers: [], employees: [], expenses: [] };

function getProducts() {
    return cloudState.ready ? cloudState.products : read(STORAGE.products, []);
}

function getSales() {
    return cloudState.ready ? cloudState.sales : read(STORAGE.sales, []);
}

function getMovements() {
    return cloudState.ready ? cloudState.movements : read(STORAGE.movements, []);
}

function getCustomers() {
    return cloudState.ready ? cloudState.customers : read(STORAGE.customers, []);
}

function getEmployees() {
    return cloudState.ready ? cloudState.employees : read(STORAGE.employees, []);
}

function getExpenses() {
    return cloudState.ready ? cloudState.expenses : read(STORAGE.expenses, []);
}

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

function todayISO() {
    // Use the browser's local calendar date, not UTC (Kenya is UTC+3).
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function localDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function money(value) {
    const currency = getSettings().currency || "KSh";

    return `${currency} ${Number(value || 0).toLocaleString(
        "en-KE",
        {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }
    )}`;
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
    return items.reduce(
        (total, item) => total + Number(callback(item) || 0),
        0
    );
}

function setMessage(selector, message, success = false) {
    const element = $(selector);

    if (!element) return;

    element.textContent = message;

    element.style.color = success
        ? "#16a34a"
        : "#dc2626";
}

function emptyRow(columns, message) {
    return `
        <tr>
            <td colspan="${columns}">
                ${safe(message)}
            </td>
        </tr>
    `;
}

function dateText(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString();
}

function isSameDay(date, day = todayISO()) {
    return String(date).slice(0, 10) === day;
}

function isBetween(date, start, end) {
    const value = String(date).slice(0, 10);

    return (!start || value >= start) &&
           (!end || value <= end);
}


// ==========================================
// 2. NAVIGATION
// ==========================================

const menuBtn = $("#menuBtn");
const sideBar = $("#sideBar");

menuBtn.addEventListener("click", () => {

    sideBar.classList.toggle("hidden");

    menuBtn.setAttribute(
        "aria-expanded",
        String(!sideBar.classList.contains("hidden"))
    );

});

document.querySelectorAll("#sideBar nav a").forEach(link => {

    link.addEventListener("click", event => {

        event.preventDefault();

        const target = link.getAttribute("href").slice(1);

        document.querySelectorAll(".page").forEach(page => {

            page.classList.toggle(
                "active",
                page.id === target
            );

        });

        document.querySelectorAll("#sideBar nav a").forEach(item => {

            item.classList.toggle(
                "active-link",
                item === link
            );

        });

        history.replaceState(null, "", `#${target}`);

        refreshPage(target);

        if (window.innerWidth < 750) {
            sideBar.classList.add("hidden");
        }

    });

});

function refreshPage(id) {

    const actions = {

        dashboard: renderDashboard,

        pos: () => {
            loadPOSOptions();
            renderCart();
            renderSalesHistory();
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

        reports: () => {
            runReport();
            loadProductIntelligence();
        },

        settings: loadSettingsForm,

        Help: renderHelpPage

    };

    if (actions[id]) {
        actions[id]();
    }

}


// ==========================================
// 3. PRODUCT MANAGEMENT
// ==========================================

const productForm = $("#productForm");

$("#addProductBtn").addEventListener("click", () => {

    productForm.classList.remove("hidden");

    productForm.reset();
    $("#productStock").readOnly = false;
    $("#productStock").title = "Opening stock for a new product";

    $("#editingProductId").value = "";

    $("#productFormTitle").textContent = "Register Product";

    setMessage("#formMessage", "");

    productForm.scrollIntoView({
        behavior: "smooth"
    });

});

$("#cancelProductBtn").addEventListener("click", () => {

    productForm.reset();

    productForm.classList.add("hidden");

});

productForm.addEventListener("submit", async event => {
    event.preventDefault();

    const editId = $("#editingProductId").value;
    const payload = {
        name: $("#productName").value.trim(),
        category: $("#productCategory").value.trim(),
        buyingPrice: Number($("#buyingPrice").value),
        sellingPrice: Number($("#sellingPrice").value),
        quantity: Number($("#productStock").value),
        minimumStock: Number($("#minimumStock").value)
    };

    if (!payload.name || !payload.category || payload.buyingPrice <= 0 ||
        payload.sellingPrice <= 0 || !Number.isInteger(payload.quantity) ||
        payload.quantity < 0 || !Number.isInteger(payload.minimumStock) ||
        payload.minimumStock < 0) {
        setMessage("#formMessage", "Please enter valid product details.");
        return;
    }

    if (!window.ShopWebCloud?.getToken()) {
        setMessage("#formMessage", "Your session has expired. Please log in again.");
        return;
    }

    try {
        if (editId) {
            const updated = await ShopWebCloud.updateProduct(editId, {
                name: payload.name,
                category: payload.category,
                buyingPrice: payload.buyingPrice,
                sellingPrice: payload.sellingPrice,
                minimumStock: payload.minimumStock
            });
            cloudState.products = cloudState.products.map(p => String(p.id) === String(editId) ? updated : p);
            setMessage("#formMessage", "Product details updated in ShopWeb Cloud.", true);
        } else {
            const created = await ShopWebCloud.createProduct(payload);
            cloudState.products.unshift(created);
            if (payload.quantity > 0) {
                cloudState.movements.unshift({
                    id: `opening-${created.id}`, date: new Date().toISOString(),
                    productId: created.id, productName: created.name,
                    type: "opening_stock", quantity: payload.quantity,
                    unitCost: payload.buyingPrice, note: "Opening stock"
                });
            }
            setMessage("#formMessage", "Product saved to ShopWeb Cloud.", true);
        }

        productForm.reset();
        $("#productStock").readOnly = false;
        $("#productStock").title = "Opening stock for a new product";
        $("#editingProductId").value = "";
        renderProducts(); renderProductSummary(); renderDashboard();
        loadPOSOptions(); loadRestockOptions();
        if (!editId) productForm.classList.add("hidden");
    } catch (error) {
        setMessage("#formMessage", error.message || "Could not save product.");
    }
});

$("#searchProduct").addEventListener("input", renderProducts);

function renderProducts() {

    const body = $("#productTableBody");

    const query = $("#searchProduct").value
        .trim()
        .toLowerCase();

    const products = getProducts()
        .filter(product => product.active !== false)
        .filter(product =>
            `${product.name} ${product.category}`
                .toLowerCase()
                .includes(query)
        );

    $("#productCountLabel").textContent =
        `${products.length} product(s)`;

    if (!products.length) {

        body.innerHTML = emptyRow(9, "No products found.");

        return;

    }

    body.innerHTML = products.map(product => {

        const unitProfit =
            Number(product.sellingPrice) -
            Number(product.buyingPrice);

        const margin = Number(product.sellingPrice) > 0
            ? unitProfit / Number(product.sellingPrice) * 100
            : 0;

        const low =
            Number(product.quantity) <=
            Number(product.minimumStock);

        return `

            <tr>

                <td>${safe(product.name)}</td>

                <td>${safe(product.category)}</td>

                <td>${money(product.buyingPrice)}</td>

                <td>${money(product.sellingPrice)}</td>

                <td class="${unitProfit < 0 ? "negative" : "positive"}">
                    ${money(unitProfit)}
                </td>

                <td>${margin.toFixed(2)}%</td>

                <td>${Number(product.quantity)}</td>

                <td class="${low ? "stock-low" : "stock-good"}">
                    ${low ? "Low stock" : "In stock"}
                </td>

                <td>

                    <button
                        class="edit-btn"
                        data-edit-product="${safe(product.id)}">
                        Edit
                    </button>

                    <button
                        class="delete-btn"
                        data-archive-product="${safe(product.id)}">
                        Archive
                    </button>

                </td>

            </tr>

        `;

    }).join("");

}

$("#productTableBody").addEventListener("click", event => {

    const edit = event.target.closest("[data-edit-product]");

    const archive = event.target.closest("[data-archive-product]");

    if (edit) {

        const product = getProducts().find(
            item => String(item.id) === edit.dataset.editProduct
        );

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

        productForm.classList.remove("hidden");

        productForm.scrollIntoView({
            behavior: "smooth"
        });

    }

    if (archive) {

        const product = getProducts().find(
            item => String(item.id) === archive.dataset.archiveProduct
        );
        if (!product || !confirm(`Archive ${product.name}?`)) return;
        archive.disabled = true;
        ShopWebCloud.archiveProduct(product.id).then(() => {
            cloudState.products = cloudState.products.filter(p => String(p.id) !== String(product.id));
            renderProducts(); renderProductSummary(); loadPOSOptions(); loadRestockOptions(); renderDashboard();
        }).catch(error => alert(error.message || "Could not archive product."))
          .finally(() => { archive.disabled = false; });

    }

});

function renderProductSummary() {

    const products = getProducts()
        .filter(product => product.active !== false);

    $("#totalProducts").textContent = products.length;

    $("#inventoryValue").textContent = money(
        sum(products, product =>
            Number(product.quantity) *
            Number(product.buyingPrice)
        )
    );

    $("#potentialProfit").textContent = money(
        sum(products, product =>
            Number(product.quantity) *
            (
                Number(product.sellingPrice) -
                Number(product.buyingPrice)
            )
        )
    );

}


// ==========================================
// 4. POINT OF SALE
// ==========================================

let cart = [];

function loadPOSOptions() {

    const select = $("#posProduct");

    const current = select.value;

    select.innerHTML = `
        <option value="">Choose a product</option>
    `;

    getProducts()
        .filter(product =>
            product.active !== false &&
            Number(product.quantity) > 0
        )
        .forEach(product => {

            const option = document.createElement("option");

            option.value = product.id;

            option.textContent =
                `${product.name} — ${money(product.sellingPrice)} (${product.quantity} available)`;

            select.appendChild(option);

        });

    if ([...select.options].some(option => option.value === current)) {
        select.value = current;
    }

    const customerSelect = $("#posCustomer");

    const selected = customerSelect.value;

    customerSelect.innerHTML =
        '<option value="">Walk-in customer</option>' +
        getCustomers().map(customer => `
            <option value="${safe(customer.id)}">
                ${safe(customer.name)}
            </option>
        `).join("");

    customerSelect.value = selected;

}

$("#posProduct").addEventListener("change", () => {

    const product = getProducts().find(
        item => String(item.id) === $("#posProduct").value
    );

    if (!product) {

        $("#posProductInfo").textContent =
            "Select a product to see its price and available stock.";

        return;

    }

    $("#posProductInfo").innerHTML = `

        <strong>${safe(product.name)}</strong>

        <br>

        Selling price: ${money(product.sellingPrice)}

        <br>

        Available stock: ${Number(product.quantity)}

    `;

});

$("#addToCartBtn").addEventListener("click", () => {

    const id = $("#posProduct").value;

    const quantity = Number($("#posQuantity").value);

    const product = getProducts().find(
        item => String(item.id) === String(id)
    );

    if (!product) {

        setMessage("#posMessage", "Please select a product.");

        return;

    }

    if (!Number.isInteger(quantity) || quantity < 1) {

        setMessage("#posMessage", "Enter a valid whole-number quantity.");

        return;

    }

    const existing = cart.find(
        item => String(item.productId) === String(id)
    );

    const quantityInCart = existing
        ? existing.quantity
        : 0;

    if (quantity + quantityInCart > Number(product.quantity)) {

        setMessage(
            "#posMessage",
            `Not enough stock. Available: ${product.quantity}.`
        );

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

    if (!cart.length) {

        body.innerHTML = emptyRow(5, "Your cart is empty.");

        $("#cartTotal").textContent = money(0);

        return;

    }

    body.innerHTML = cart.map((item, index) => `

        <tr>

            <td>${safe(item.name)}</td>

            <td>${item.quantity}</td>

            <td>${money(item.sellingPrice)}</td>

            <td>${money(item.quantity * item.sellingPrice)}</td>

            <td>
                <button
                    class="remove-cart-btn"
                    data-remove-cart="${index}">
                    Remove
                </button>
            </td>

        </tr>

    `).join("");

    $("#cartTotal").textContent = money(
        sum(cart, item =>
            item.quantity * item.sellingPrice
        )
    );

}

$("#cartTableBody").addEventListener("click", event => {

    const button = event.target.closest("[data-remove-cart]");

    if (!button) return;

    cart.splice(Number(button.dataset.removeCart), 1);

    renderCart();

});

$("#clearCartBtn").addEventListener("click", () => {

    cart = [];

    renderCart();

    setMessage("#posMessage", "Cart cleared.", true);

});

$("#checkoutBtn").addEventListener("click", async () => {
    if (!cart.length) {
        setMessage("#posMessage", "Your cart is empty.");
        return;
    }

    if (!window.ShopWebCloud?.getToken()) {
        setMessage("#posMessage", "Your session has expired. Please log in again.");
        return;
    }

    const products = getProducts();
    const requested = new Map();
    for (const item of cart) {
        requested.set(String(item.productId), (requested.get(String(item.productId)) || 0) + Number(item.quantity));
    }
    for (const [productId, quantity] of requested) {
        const product = products.find(p => String(p.id) === productId);
        if (!product || product.active === false || Number(product.quantity) < quantity) {
            setMessage("#posMessage", `Stock changed for ${product?.name || "a cart item"}. Review your cart.`);
            loadPOSOptions();
            return;
        }
    }

    const customerId = $("#posCustomer").value || null;
    const paymentMethod = $("#paymentMethod").value;
    const saleNumber = `SW-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const payload = {
        saleNumber,
        customerId: customerId ? Number(customerId) : null,
        paymentMethod,
        items: cart.map(item => ({
            productId: Number(item.productId),
            quantity: Number(item.quantity)
        }))
    };

    const checkoutButton = $("#checkoutBtn");
    checkoutButton.disabled = true;
    const previousLabel = checkoutButton.textContent;
    checkoutButton.textContent = "Processing…";
    setMessage("#posMessage", "Sending sale to ShopWeb Cloud…");

    try {
        const created = await ShopWebCloud.createSale(payload);
        // Once createSale succeeds, the sale is committed. Clear the cart before
        // refreshing so a temporary read failure cannot cause a duplicate retry.
        cart = [];
        renderCart();
        setMessage("#posMessage", `Sale ${created.saleNumber || saleNumber} saved. Refreshing cloud records…`, true);

        try {
            const [sales, freshProducts, movements] = await Promise.all([
                ShopWebCloud.sales(), ShopWebCloud.products(), ShopWebCloud.movements()
            ]);
            cloudState.sales = Array.isArray(sales) ? sales.map(normalizeCloudSale) : [];
            cloudState.products = Array.isArray(freshProducts) ? freshProducts : [];
            cloudState.movements = Array.isArray(movements) ? movements : [];
            cloudState.ready = true;
            loadPOSOptions();
            renderSalesHistory();
            renderProducts();
            renderProductSummary();
            renderInventory();
            renderCustomers();
            renderDashboard();
            runReport();
            const completed = cloudState.sales.find(s => String(s.id) === String(created.id));
            const revenue = Number(completed?.revenue ?? created.revenue ?? 0);
            const grossProfit = Number(completed?.grossProfit ?? created.grossProfit ?? 0);
            setMessage("#posMessage", `Sale ${created.saleNumber || saleNumber} completed in ShopWeb Cloud! Revenue: ${money(revenue)} | gross profit: ${money(grossProfit)}`, true);
        } catch (refreshError) {
            console.error("Sale saved, but cloud refresh failed:", refreshError);
            setMessage("#posMessage", `Sale ${created.saleNumber || saleNumber} was saved successfully. Refresh failed; reload the page before processing another sale.`, true);
        }
    } catch (error) {
        console.error("Cloud sale failed:", error);
        setMessage("#posMessage", error.message || "Sale could not be completed. Your cart has been kept; verify sales history before retrying.");
    } finally {
        checkoutButton.disabled = false;
        checkoutButton.textContent = previousLabel;
    }
});

function normalizeCloudSale(sale) {
    const customer = getCustomers().find(c => String(c.id) === String(sale.customerId));
    const items = (sale.items || []).map(item => ({
        ...item,
        name: item.productName,
        sellingPrice: Number(item.unitPrice ?? item.sellingPrice ?? 0),
        unitCost: Number(item.unitCost ?? 0),
        revenue: Number(item.lineRevenue ?? item.revenue ?? 0),
        cost: Number(item.lineCogs ?? item.cost ?? 0),
        grossProfit: Number(item.lineRevenue ?? 0) - Number(item.lineCogs ?? 0)
    }));
    const outstanding = Number(sale.amountOutstanding ?? 0);
    return {
        ...sale,
        customerName: sale.customerName || customer?.name || "Walk-in",
        costOfGoodsSold: Number(sale.cogs ?? sale.costOfGoodsSold ?? 0),
        grossProfit: Number(sale.grossProfit ?? 0),
        amountReceived: Number(sale.amountReceived ?? 0),
        amountOutstanding: outstanding,
        paymentStatus: outstanding <= 0 ? "Paid" : (Number(sale.amountReceived || 0) > 0 ? "Partially paid" : "Unpaid"),
        items
    };
}

function renderSalesHistory() {

    const body = $("#salesHistoryBody");

    const sales = getSales().slice(0, 20);

    if (!sales.length) {

        body.innerHTML = emptyRow(9, "No sales recorded yet.");

        return;

    }

    body.innerHTML = sales.map(sale => `

        <tr>

            <td>${safe(String(sale.id).slice(-10))}</td>

            <td>${dateText(sale.date)}</td>

            <td>${safe(sale.customerName || "Walk-in")}</td>

            <td>${safe(sale.paymentMethod || "—")}${sale.paymentMethod === "Credit" ? ` (${money(sale.amountOutstanding ?? sale.revenue)} due)` : ""}</td>

            <td>${sum(sale.items || [], item => item.quantity)}</td>

            <td>${money(sale.revenue)}</td>

            <td>${money(sale.costOfGoodsSold)}</td>

            <td>${money(sale.grossProfit)}</td>
            <td>${Number(sale.amountOutstanding || 0) > 0 ? `<button class="primary-btn" data-collect-payment="${safe(sale.id)}">Collect ${money(sale.amountOutstanding)}</button>` : '<span class="muted">—</span>'}</td>

        </tr>

    `).join("");

}

$("#salesHistoryBody").addEventListener("click", async event => {
    const button = event.target.closest("[data-collect-payment]");
    if (!button) return;
    const sale = getSales().find(item => String(item.id) === button.dataset.collectPayment);
    if (!sale) return;
    const outstanding = Number(sale.amountOutstanding || 0);
    if (outstanding <= 0) return;

    const rawAmount = prompt(`Outstanding balance: ${money(outstanding)}\nEnter amount received:`);
    if (rawAmount === null) return;
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0 || amount > outstanding) {
        alert(`Enter an amount greater than zero and not more than ${money(outstanding)}.`);
        return;
    }
    const method = prompt("Payment method: Cash, M-Pesa, Card or Bank", "M-Pesa");
    if (method === null) return;
    const normalizedMethod = method.trim();
    if (!["Cash", "M-Pesa", "Card", "Bank"].includes(normalizedMethod)) {
        alert("Choose Cash, M-Pesa, Card or Bank.");
        return;
    }
    const reference = prompt("Payment reference (optional):", "");
    if (reference === null) return;

    button.disabled = true;
    try {
        await ShopWebCloud.collectPayment(sale.id, { amount, method: normalizedMethod, reference: reference.trim() });
        const [sales, customers] = await Promise.all([ShopWebCloud.sales(), ShopWebCloud.customers()]);
        cloudState.customers = Array.isArray(customers) ? customers : [];
        cloudState.sales = Array.isArray(sales) ? sales.map(normalizeCloudSale) : [];
        renderSalesHistory();
        renderCustomers();
        renderDashboard();
        runReport();
        setMessage("#posMessage", `Payment of ${money(amount)} recorded successfully.`, true);
    } catch (error) {
        alert(error.message || "Payment could not be recorded.");
        button.disabled = false;
    }
});


// ==========================================
// 5. INVENTORY MANAGEMENT
// ==========================================

function loadRestockOptions() {

    const select = $("#restockProduct");

    const current = select.value;

    select.innerHTML = `
        <option value="">Select product</option>
    `;

    getProducts()
        .filter(product => product.active !== false)
        .forEach(product => {

            const option = document.createElement("option");

            option.value = product.id;

            option.textContent =
                `${product.name} (Stock: ${product.quantity})`;

            select.appendChild(option);

        });

    if ([...select.options].some(option => option.value === current)) {
        select.value = current;
    }

}

$("#restockProduct").addEventListener("change", () => {

    const product = getProducts().find(
        item => String(item.id) === $("#restockProduct").value
    );

    if (product) {

        $("#restockUnitCost").value =
            Number(product.buyingPrice).toFixed(2);

    }

});

$("#restockForm").addEventListener("submit", async event => {
    event.preventDefault();
    const productId = $("#restockProduct").value;
    const quantity = Number($("#restockQuantity").value);
    const unitCost = Number($("#restockUnitCost").value);
    const product = getProducts().find(p => String(p.id) === String(productId));

    if (!product || !Number.isInteger(quantity) || quantity < 1 || unitCost <= 0) {
        setMessage("#restockMessage", "Enter a product, valid quantity and unit cost.");
        return;
    }
    if (!window.ShopWebCloud?.getToken()) {
        setMessage("#restockMessage", "Your session has expired. Please log in again.");
        return;
    }

    try {
        const result = await ShopWebCloud.restock({
            productId: Number(productId), quantity, unitCost,
            note: $("#restockSupplier").value.trim() || "Supplier not specified"
        });
        cloudState.products = cloudState.products.map(p => String(p.id) === String(result.product.id) ? result.product : p);
        cloudState.movements.unshift({
            id: result.movementId, date: new Date().toISOString(),
            productId: result.product.id, productName: result.product.name,
            type: "restock", quantity, unitCost,
            note: $("#restockSupplier").value.trim() || "Supplier not specified"
        });
        $("#restockForm").reset();
        setMessage("#restockMessage", `${quantity} units added. New average unit cost: ${money(result.product.buyingPrice)}.`, true);
        renderInventory(); renderProducts(); renderProductSummary(); renderDashboard();
        loadPOSOptions(); loadRestockOptions();
    } catch (error) {
        setMessage("#restockMessage", error.message || "Restock failed. Stock was not changed.");
    }
});

function renderInventory() {

    const products = getProducts()
        .filter(product => product.active !== false);

    $("#inventoryUnits").textContent =
        sum(products, product => product.quantity);

    $("#inventoryCostTotal").textContent = money(
        sum(products, product =>
            product.quantity * product.buyingPrice
        )
    );

    $("#inventoryLowCount").textContent =
        products.filter(product =>
            Number(product.quantity) <=
            Number(product.minimumStock)
        ).length;

    const body = $("#inventoryTableBody");

    body.innerHTML = products.length
        ? products.map(product => {

            const low =
                Number(product.quantity) <=
                Number(product.minimumStock);

            return `

                <tr>

                    <td>${safe(product.name)}</td>

                    <td>${product.quantity}</td>

                    <td>${money(product.buyingPrice)}</td>

                    <td>${money(product.quantity * product.buyingPrice)}</td>

                    <td>${product.minimumStock}</td>

                    <td class="${low ? "stock-low" : "stock-good"}">
                        ${low ? "Low stock" : "Healthy"}
                    </td>

                </tr>

            `;

        }).join("")
        : emptyRow(6, "No products registered.");

    const movementBody = $("#movementTableBody");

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

            </tr>

        `).join("")
        : emptyRow(6, "No stock movements recorded.");

}


// ==========================================
// 6. CUSTOMER MANAGEMENT
// ==========================================

$("#customerForm").addEventListener("submit", async event => {
    event.preventDefault();
    const name = $("#customerName").value.trim();
    if (!name) return;
    const button = event.currentTarget.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        const customer = await ShopWebCloud.createCustomer({
            name,
            phone: $("#customerPhone").value.trim(),
            email: $("#customerEmail").value.trim()
        });
        cloudState.customers = [...getCustomers(), customer];
        cloudState.ready = true;
        $("#customerForm").reset();
        setMessage("#customerMessage", "Customer saved to ShopWeb Cloud.", true);
        renderCustomers();
        loadPOSOptions();
    } catch (error) {
        setMessage("#customerMessage", error.message || "Customer could not be saved.");
    } finally {
        button.disabled = false;
    }
});
$("#searchCustomer").addEventListener("input", renderCustomers);

function renderCustomers() {

    const body = $("#customerTableBody");

    const query = $("#searchCustomer").value.toLowerCase();

    const customers = getCustomers().filter(customer => {

        return (
            `${customer.name} ${customer.phone} ${customer.email}`
        ).toLowerCase().includes(query);

    });

    body.innerHTML = customers.length
        ? customers.map(customer => {

            const purchases = getSales().filter(
                sale => String(sale.customerId) === String(customer.id)
            );

            return `

                <tr>

                    <td>${safe(customer.name)}</td>

                    <td>${safe(customer.phone || "—")}</td>

                    <td>${safe(customer.email || "—")}</td>

                    <td>${purchases.length}</td>

                    <td>${money(sum(purchases, sale => sale.revenue))}</td>
                    <td>${money(sum(purchases, sale => Number(sale.amountOutstanding || 0)))}</td>

                    <td>

                        <button
                            class="delete-btn"
                            data-delete-customer="${safe(customer.id)}">
                            Delete
                        </button>

                    </td>

                </tr>

            `;

        }).join("")
        : emptyRow(7, "No customers found.");

}

$("#customerTableBody").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-customer]");
    if (!button) return;
    if (!confirm("Delete this customer record? Customers with sales history cannot be deleted.")) return;
    button.disabled = true;
    try {
        await ShopWebCloud.deleteCustomer(button.dataset.deleteCustomer);
        cloudState.customers = getCustomers().filter(customer => String(customer.id) !== button.dataset.deleteCustomer);
        renderCustomers();
        loadPOSOptions();
        setMessage("#customerMessage", "Customer deleted from ShopWeb Cloud.", true);
    } catch (error) {
        setMessage("#customerMessage", error.message || "Customer could not be deleted.");
        button.disabled = false;
    }
});


// ==========================================
// 7. EMPLOYEE MANAGEMENT
// ==========================================

$("#employeeForm").addEventListener("submit", async event => {
    event.preventDefault();
    const button = $("#employeeForm button[type=submit]");
    const payload = {
        name: $("#employeeName").value.trim(),
        role: $("#employeeRole").value,
        phone: $("#employeePhone").value.trim(),
        startDate: $("#employeeStartDate").value || null
    };
    if (!payload.name) return setMessage("#employeeMessage", "Enter the employee's name.");
    button.disabled = true;
    try {
        const employee = await ShopWebCloud.createEmployee(payload);
        cloudState.employees = [...getEmployees(), employee];
        $("#employeeForm").reset();
        setMessage("#employeeMessage", "Employee saved to ShopWeb Cloud.", true);
        renderEmployees();
    } catch (error) {
        setMessage("#employeeMessage", error.message || "Employee could not be saved.");
    } finally {
        button.disabled = false;
    }
});

function renderEmployees() {

    const body = $("#employeeTableBody");

    const employees = getEmployees();

    body.innerHTML = employees.length
        ? employees.map(employee => `

            <tr>

                <td>${safe(employee.name)}</td>

                <td>${safe(employee.role)}</td>

                <td>${safe(employee.phone || "—")}</td>

                <td>${safe(employee.startDate || "—")}</td>

                <td>

                    <button
                        class="delete-btn"
                        data-delete-employee="${safe(employee.id)}">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("")
        : emptyRow(5, "No employees registered.");

}

$("#employeeTableBody").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-employee]");
    if (!button || !confirm("Remove this employee from the active staff register?")) return;
    button.disabled = true;
    try {
        await ShopWebCloud.archiveEmployee(button.dataset.deleteEmployee);
        cloudState.employees = getEmployees().filter(employee => String(employee.id) !== button.dataset.deleteEmployee);
        renderEmployees();
        setMessage("#employeeMessage", "Employee removed from the active register.", true);
    } catch (error) {
        setMessage("#employeeMessage", error.message || "Employee could not be removed.");
        button.disabled = false;
    }
});

// ==========================================
// 8. EXPENSE MANAGEMENT
// ==========================================

$("#expenseDate").value = todayISO();

$("#expenseForm").addEventListener("submit", async event => {
    event.preventDefault();
    const amount = Number($("#expenseAmount").value);
    const date = $("#expenseDate").value;
    const payload = {
        description: $("#expenseDescription").value.trim(),
        category: $("#expenseCategory").value,
        amount,
        date
    };
    if (!Number.isFinite(amount) || amount <= 0 || !date || !payload.description) {
        return setMessage("#expenseMessage", "Enter a description, valid amount and date.");
    }
    const button = $("#expenseForm button[type=submit]");
    button.disabled = true;
    try {
        const expense = await ShopWebCloud.createExpense(payload);
        cloudState.expenses = [expense, ...getExpenses()];
        $("#expenseForm").reset();
        $("#expenseDate").value = todayISO();
        setMessage("#expenseMessage", "Expense saved to ShopWeb Cloud.", true);
        renderExpenses();
        renderDashboard();
        runReport();
    } catch (error) {
        setMessage("#expenseMessage", error.message || "Expense could not be saved.");
    } finally {
        button.disabled = false;
    }
});
function renderExpenses() {

    const expenses = getExpenses();

    const month = todayISO().slice(0, 7);

    const monthlyExpenses = expenses.filter(
        expense => String(expense.date).startsWith(month)
    );

    $("#expenseMonthTotal").textContent = money(
        sum(monthlyExpenses, expense => expense.amount)
    );

    $("#expenseAllTotal").textContent = money(
        sum(expenses, expense => expense.amount)
    );

    $("#expenseRecordCount").textContent = expenses.length;

    const body = $("#expenseTableBody");

    body.innerHTML = expenses.length
        ? expenses.map(expense => `

            <tr>

                <td>${safe(expense.date)}</td>

                <td>${safe(expense.description)}</td>

                <td>${safe(expense.category)}</td>

                <td>${money(expense.amount)}</td>

                <td>

                    <button
                        class="delete-btn"
                        data-delete-expense="${safe(expense.id)}">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("")
        : emptyRow(5, "No expenses recorded.");

}

$("#expenseTableBody").addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-expense]");
    if (!button || !confirm("Delete this expense record? This will change profit reports.")) return;
    button.disabled = true;
    try {
        await ShopWebCloud.deleteExpense(button.dataset.deleteExpense);
        cloudState.expenses = getExpenses().filter(expense => String(expense.id) !== button.dataset.deleteExpense);
        renderExpenses();
        renderDashboard();
        runReport();
        setMessage("#expenseMessage", "Expense deleted from ShopWeb Cloud.", true);
    } catch (error) {
        setMessage("#expenseMessage", error.message || "Expense could not be deleted.");
        button.disabled = false;
    }
});

// ==========================================
// 9. DASHBOARD
// ==========================================

let weeklyChart = null;

function renderDashboard() {

    const sales = getSales();

    const products = getProducts()
        .filter(product => product.active !== false);

    const expenses = getExpenses();

    const today = todayISO();

    const month = today.slice(0, 7);

    const todaysSales = sales.filter(
        sale => isSameDay(sale.date, today)
    );

    $("#todaySalesAmount").textContent = money(
        sum(todaysSales, sale => sale.revenue)
    );

    $("#todayProfitAmount").textContent = money(
        sum(todaysSales, sale => sale.grossProfit)
    );

    $("#productsInStock").textContent =
        sum(products, product => product.quantity);

    $("#lowStockItems").textContent =
        products.filter(product =>
            Number(product.quantity) <=
            Number(product.minimumStock)
        ).length;

    const monthlySales = sales.filter(
        sale => String(sale.date).slice(0, 7) === month
    );

    const monthlyExpenses = expenses.filter(
        expense => String(expense.date).startsWith(month)
    );

    const monthlyGrossProfit = sum(
        monthlySales,
        sale => sale.grossProfit
    );

    const monthlyExpenseTotal = sum(
        monthlyExpenses,
        expense => expense.amount
    );

    const netProfit = monthlyGrossProfit - monthlyExpenseTotal;

    $("#monthNetProfit").textContent = money(netProfit);

    $("#monthNetProfit").classList.toggle(
        "negative",
        netProfit < 0
    );

    $("#monthExpenses").textContent =
        money(monthlyExpenseTotal);

    $("#todayDate").textContent =
        new Date().toLocaleDateString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "short",
            year: "numeric"
        });

    // LOW STOCK ALERTS

    const lowStock = products.filter(product =>
        Number(product.quantity) <=
        Number(product.minimumStock)
    );

    const lowStockContainer = $("#dashboardLowStock");

    lowStockContainer.innerHTML = lowStock.length
        ? lowStock.map(product => `

            <div class="list-row">

                <span>${safe(product.name)}</span>

                <strong class="stock-low">
                    ${product.quantity} left
                </strong>

            </div>

        `).join("")
        : "No low-stock products.";

    // RECENT SALES

    const recentContainer = $("#dashboardRecentSales");

    const recentSales = sales.slice(0, 5);

    recentContainer.innerHTML = recentSales.length
        ? recentSales.map(sale => `

            <div class="list-row">

                <span>
                    ${safe(sale.customerName || "Walk-in")}
                    <br>
                    <small>${dateText(sale.date)}</small>
                </span>

                <strong>${money(sale.revenue)}</strong>

            </div>

        `).join("")
        : "No sales recorded yet.";

    renderWeeklyChart();

}


// ==========================================
// 10. WEEKLY SALES CHART
// ==========================================

function renderWeeklyChart() {

    const canvas = $("#weeklySalesChart");

    if (typeof Chart === "undefined") {

        $("#chartFallback").classList.remove("hidden");

        return;

    }

    $("#chartFallback").classList.add("hidden");

    const labels = [];

    const revenue = [];

    const profit = [];

    for (let i = 6; i >= 0; i--) {

        const date = new Date();

        date.setDate(date.getDate() - i);

        const key = localDateKey(date);

        labels.push(
            date.toLocaleDateString(undefined, {
                weekday: "short"
            })
        );

        const dailySales = getSales().filter(
            sale => isSameDay(sale.date, key)
        );

        revenue.push(
            sum(dailySales, sale => sale.revenue)
        );

        profit.push(
            sum(dailySales, sale => sale.grossProfit)
        );

    }

    if (weeklyChart) {
        weeklyChart.destroy();
    }

    weeklyChart = new Chart(canvas, {

        type: "bar",

        data: {

            labels,

            datasets: [

                {
                    label: "Revenue (KSh)",
                    data: revenue,
                    backgroundColor: "#2563eb"
                },

                {
                    label: "Gross Profit (KSh)",
                    data: profit,
                    backgroundColor: "#16a34a"
                }

            ]

        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            plugins: {

                legend: {
                    position: "bottom"
                }

            },

            scales: {

                y: {
                    beginAtZero: true
                }

            }

        }

    });

}


// ==========================================
// 11. BUSINESS REPORTS
// ==========================================

function selectedReportData() {

    const start = $("#reportStart").value;

    const end = $("#reportEnd").value;

    const sales = getSales().filter(
        sale => isBetween(sale.date, start, end)
    );

    const expenses = getExpenses().filter(
        expense => isBetween(expense.date, start, end)
    );

    const revenue = sum(sales, sale => sale.revenue);

    const cogs = sum(
        sales,
        sale => sale.costOfGoodsSold
    );

    const gross = revenue - cogs;

    const expense = sum(
        expenses,
        item => item.amount
    );

    const net = gross - expense;

    const margin = revenue > 0
        ? net / revenue * 100
        : 0;

    return {
        sales,
        expenses,
        revenue,
        cogs,
        gross,
        expense,
        net,
        margin
    };

}

function runReport() {

    const data = selectedReportData();

    $("#reportRevenue").textContent =
        money(data.revenue);

    $("#reportCOGS").textContent =
        money(data.cogs);

    $("#reportGrossProfit").textContent =
        money(data.gross);

    $("#reportExpenses").textContent =
        money(data.expense);

    $("#reportNetProfit").textContent =
        money(data.net);

    $("#reportNetProfit").classList.toggle(
        "negative",
        data.net < 0
    );

    $("#reportNetProfit").classList.toggle(
        "positive",
        data.net > 0
    );

    $("#reportNetMargin").textContent =
        `${data.margin.toFixed(2)}%`;

    $("#reportExplanation").textContent =

        `Revenue of ${money(data.revenue)} less cost of goods sold ` +
        `${money(data.cogs)} gives gross profit of ${money(data.gross)}. ` +
        `After operating expenses of ${money(data.expense)}, ` +
        `the recorded net result is ${money(data.net)}. ` +
        `Net margin is net profit or loss divided by sales revenue. ` +
        `This report only includes information recorded in ShopWeb.`;

    const body = $("#reportSalesBody");

    body.innerHTML = data.sales.length
        ? data.sales.map(sale => `

            <tr>

                <td>${safe(String(sale.id).slice(-10))}</td>

                <td>${dateText(sale.date)}</td>

                <td>${safe(sale.customerName || "Walk-in")}</td>

                <td>${money(sale.revenue)}</td>

                <td>${money(sale.costOfGoodsSold)}</td>

                <td>${money(sale.grossProfit)}</td>

            </tr>

        `).join("")
        : emptyRow(6, "No sales in this date range.");

}

$("#runReportBtn").addEventListener("click", runReport);

$("#allTimeReportBtn").addEventListener("click", () => {

    $("#reportStart").value = "";

    $("#reportEnd").value = "";

    runReport();

});


// ==========================================
// 11A. PRODUCT INTELLIGENCE
// ==========================================

let productIntelligenceRequest = 0;

function renderProductLeader(elementId, product, metricLabel, metricValue) {
    const element = $(`#${elementId}`);
    if (!element) return;

    if (!product) {
        element.innerHTML = `<span class="pi-empty">No sales recorded this month.</span>`;
        return;
    }

    element.innerHTML = `
        <strong>${safe(product.name)}</strong>
        <span>${safe(metricLabel)}: ${safe(metricValue)}</span>
    `;
}

function renderProductIntelligence(data) {
    const period = data.period || {};
    const month = data.month || {};
    const periodLabel = `${period.start || "—"} to ${period.end || "—"}`;
    const monthLabel = `${month.start || "—"} to ${month.end || "—"}`;

    $("#productIntelligencePeriod").textContent = `Last 7 days: ${periodLabel}`;
    $("#productIntelligenceMonth").textContent = `Current month: ${monthLabel}`;

    const leaders = data.monthlyLeaders || {};
    renderProductLeader(
        "piTopUnits", leaders.units,
        "Units sold", leaders.units ? `${Number(leaders.units.unitsSold).toLocaleString("en-KE")} units` : ""
    );
    renderProductLeader(
        "piTopRevenue", leaders.revenue,
        "Revenue", leaders.revenue ? money(leaders.revenue.revenue) : ""
    );
    renderProductLeader(
        "piTopProfit", leaders.grossProfit,
        "Gross profit", leaders.grossProfit ? money(leaders.grossProfit.grossProfit) : ""
    );

    const products = Array.isArray(data.products) ? data.products : [];
    $("#piProductCount").textContent = products.length.toLocaleString("en-KE");

    const productBody = $("#productIntelligenceBody");
    productBody.innerHTML = products.length ? products.map(product => {
        const level = product.demandLevel || "low";
        const levelLabel = level === "high" ? "High" : level === "moderate" ? "Moderate" : "Low";
        const confidenceLabel = product.confidence === "limited_availability"
            ? "Limited stock coverage"
            : product.confidence === "historical_only" ? "Archived" : "Good coverage";
        return `
            <tr>
                <td><strong>${safe(product.name)}</strong><div class="muted">${safe(product.category || "General")}</div></td>
                <td>${Number(product.unitsSold || 0).toLocaleString("en-KE")}</td>
                <td>${Number(product.salesDays || 0)} / 7</td>
                <td>${Number(product.availableDays || 0)} / 7</td>
                <td>${money(product.revenue)}</td>
                <td>${money(product.grossProfit)}</td>
                <td>${Number(product.currentStock || 0).toLocaleString("en-KE")}</td>
                <td><span class="pi-badge pi-${safe(level)}">${levelLabel}</span><small class="pi-confidence">${safe(confidenceLabel)}</small></td>
                <td class="pi-guidance">${safe(product.recommendation || "Review sales and stock records.")}</td>
            </tr>
        `;
    }).join("") : emptyRow(9, "No active products found.");

    const monthlyProducts = Array.isArray(data.monthlyTopProducts) ? data.monthlyTopProducts : [];
    const monthlyBody = $("#monthlyProductIntelligenceBody");
    monthlyBody.innerHTML = monthlyProducts.length ? monthlyProducts.map((product, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${safe(product.name)}</td>
            <td>${Number(product.unitsSold || 0).toLocaleString("en-KE")}</td>
            <td>${money(product.revenue)}</td>
            <td>${money(product.grossProfit)}</td>
        </tr>
    `).join("") : emptyRow(5, "No product sales recorded this month.");
}

async function loadProductIntelligence() {
    const productBody = $("#productIntelligenceBody");
    if (!productBody) return;

    const requestId = ++productIntelligenceRequest;
    const refreshButton = $("#refreshProductIntelligenceBtn");
    if (refreshButton) refreshButton.disabled = true;
    productBody.innerHTML = emptyRow(9, "Analysing recent product sales and stock availability...");
    $("#monthlyProductIntelligenceBody").innerHTML = emptyRow(5, "Loading monthly product rankings...");

    try {
        if (!window.ShopWebCloud?.getToken()) {
            throw new Error("Sign in to view product intelligence.");
        }
        const data = await ShopWebCloud.productIntelligence();
        if (requestId !== productIntelligenceRequest) return;
        renderProductIntelligence(data);
    } catch (error) {
        if (requestId !== productIntelligenceRequest) return;
        productBody.innerHTML = emptyRow(9, error.message || "Product intelligence could not be loaded.");
        $("#monthlyProductIntelligenceBody").innerHTML = emptyRow(5, "Monthly rankings are unavailable.");
        $("#productIntelligencePeriod").textContent = "Product analysis unavailable";
        console.error("Product Intelligence error:", error);
    } finally {
        if (requestId === productIntelligenceRequest && refreshButton) {
            refreshButton.disabled = false;
        }
    }
}

$("#refreshProductIntelligenceBtn")?.addEventListener("click", loadProductIntelligence);


// ==========================================
// 12. EXPORT REPORT TO CSV
// ==========================================

function downloadCSV(filename, rows) {

    const csv = rows.map(row =>

        row.map(value =>

            `"${String(value ?? "").replace(/"/g, '""')}"`

        ).join(",")

    ).join("\r\n");

    const blob = new Blob(
        [csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = filename;

    link.click();

    URL.revokeObjectURL(url);

}

$("#exportReportBtn").addEventListener("click", () => {

    const data = selectedReportData();

    const rows = [

        [
            "Sale ID",
            "Date",
            "Customer",
            "Revenue",
            "COGS",
            "Gross Profit"
        ],

        ...data.sales.map(sale => [

            sale.id,

            sale.date,

            sale.customerName || "Walk-in",

            sale.revenue,

            sale.costOfGoodsSold,

            sale.grossProfit

        ]),

        [],

        ["Financial Summary", "Amount"],

        ["Revenue", data.revenue],

        ["Cost of Goods Sold", data.cogs],

        ["Gross Profit", data.gross],

        ["Operating Expenses", data.expense],

        ["Net Profit / Loss", data.net],

        ["Net Profit Margin (%)", data.margin.toFixed(2)]

    ];

    downloadCSV("shopweb-report.csv", rows);

});


// ==========================================
// 13. SETTINGS
// ==========================================

function loadSettingsForm() {

    const settings = getSettings();

    $("#shopName").value = settings.shopName || "";

    $("#shopPhone").value = settings.shopPhone || "";

    $("#shopLocation").value = settings.shopLocation || "";

    $("#currency").value = settings.currency || "KSh";

}

$("#settingsForm").addEventListener("submit", event => {

    event.preventDefault();

    const settings = {

        shopName: $("#shopName").value.trim(),

        shopPhone: $("#shopPhone").value.trim(),

        shopLocation: $("#shopLocation").value.trim(),

        currency: $("#currency").value

    };

    write(STORAGE.settings, settings);

    $("#headerShopName").textContent =
        settings.shopName || "My Shop";

    setMessage(
        "#settingsMessage",
        "Settings saved successfully.",
        true
    );

    renderDashboard();

    renderProducts();

    renderInventory();

    renderSalesHistory();

});


// ==========================================
// 14. DATA BACKUP
// ==========================================

$("#backupDataBtn").addEventListener("click", () => {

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

    const blob = new Blob(

        [JSON.stringify(backup, null, 2)],

        { type: "application/json" }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download = "shopweb-backup.json";

    link.click();

    URL.revokeObjectURL(url);

});


// ==========================================
// 15. INITIALIZE SHOPWEB
// ==========================================

async function initialize() {

    // Product and inventory data must never silently fall back to stale browser records.
    cloudState.ready = true;
    cloudState.products = [];
    cloudState.movements = [];
    cloudState.sales = [];
    cloudState.customers = [];
    cloudState.employees = [];
    cloudState.expenses = [];

    // Load authoritative business records before rendering the interface.
    if (window.ShopWebCloud?.getToken()) {
        try {
            const [products, movements, sales, customers, employees, expenses] = await Promise.all([
                ShopWebCloud.products(), ShopWebCloud.movements(),
                ShopWebCloud.sales(), ShopWebCloud.customers(),
                ShopWebCloud.employees(), ShopWebCloud.expenses()
            ]);
            cloudState.products = Array.isArray(products) ? products : [];
            cloudState.movements = Array.isArray(movements) ? movements : [];
            cloudState.customers = Array.isArray(customers) ? customers : [];
            cloudState.employees = Array.isArray(employees) ? employees : [];
            cloudState.expenses = Array.isArray(expenses) ? expenses : [];
            cloudState.sales = Array.isArray(sales) ? sales.map(normalizeCloudSale) : [];
            cloudState.ready = true;
        } catch (error) {
            console.error("ShopWeb cloud startup failed:", error);
            if (error.status === 402) {
                console.info("ShopWeb account is authenticated but subscription activation is pending.");
            } else if (error.status === 401 || error.status === 422) {
                console.info("ShopWeb requires a valid login session.");
            } else {
                console.error(`Could not load ShopWeb Cloud data: ${error.message}`);
            }
        }
    } else {
        console.warn("ShopWeb Cloud: no access token found. Product and inventory changes are disabled until login provides a token.");
    }

    $("#headerShopName").textContent =
        getSettings().shopName || "My Shop";

    $("#expenseDate").value = todayISO();

    renderProducts();

    renderProductSummary();

    loadPOSOptions();

    renderCart();

    renderSalesHistory();

    loadRestockOptions();

    renderInventory();

    renderCustomers();

    renderEmployees();

    renderExpenses();

    renderDashboard();

    loadSettingsForm();

    runReport();
    await loadProductIntelligence();

    // Restore the last selected page from URL.

    const hash = location.hash.slice(1);

    if (hash && document.getElementById(hash)) {

        const link = document.querySelector(
            `#sideBar nav a[href="#${hash}"]`
        );

        if (link) {
            link.click();
        }

    }

}


// ==========================================
// 16. BUSINESS HEALTH CHECK + HELP CENTRE
// ==========================================

function ensureBusinessHealthPanel() {
    if ($("#businessHealthPanel")) return;
    const dashboard = $("#dashboard");
    const cards = dashboard?.querySelector(".dashboard-cards");
    if (!dashboard || !cards) return;

    const panel = document.createElement("section");
    panel.id = "businessHealthPanel";
    panel.className = "panel section-gap";
    panel.innerHTML = `
        <div class="chart-header">
            <div><h2>Business Health Check</h2><p>Insights based on the records in your ShopWeb account.</p></div>
            <span class="chart-period">Live analysis</span>
        </div>
        <div id="businessHealthInsights" class="simple-list"></div>
    `;
    cards.insertAdjacentElement("afterend", panel);
}

function renderBusinessHealth() {
    ensureBusinessHealthPanel();
    const container = $("#businessHealthInsights");
    if (!container) return;

    const today = todayISO();
    const month = today.slice(0, 7);
    const products = getProducts().filter(p => p.active !== false);
    const sales = getSales();
    const expenses = getExpenses();
    const monthSales = sales.filter(s => String(s.date || "").slice(0, 7) === month);
    const monthExpenses = expenses.filter(e => String(e.date || "").slice(0, 7) === month);
    const revenue = sum(monthSales, s => s.revenue);
    const cogs = sum(monthSales, s => s.costOfGoodsSold ?? s.cogs ?? 0);
    const gross = revenue - cogs;
    const expenseTotal = sum(monthExpenses, e => e.amount);
    const net = gross - expenseTotal;
    const lowStock = products.filter(p => Number(p.quantity) <= Number(p.minimumStock));
    const negativeMargin = products.filter(p => Number(p.sellingPrice) < Number(p.buyingPrice));
    const thinMargin = products.filter(p => Number(p.sellingPrice) >= Number(p.buyingPrice) && Number(p.sellingPrice) > 0 && ((Number(p.sellingPrice) - Number(p.buyingPrice)) / Number(p.sellingPrice) * 100) < 10);
    const creditSales = sales.filter(s => Number(s.amountOutstanding ?? (s.paymentMethod === "Credit" ? s.revenue : 0)) > 0);
    const outstanding = sum(creditSales, s => s.amountOutstanding ?? s.revenue);

    const insights = [];
    if (!sales.length && !expenses.length && !products.length) {
        insights.push({title: "Let's get started", detail: "Register your first product, record its opening stock and process a test sale to activate your business insights.", type: "info"});
    } else {
        insights.push({title: net >= 0 ? "Monthly profitability" : "Monthly loss warning", detail: `This month's recorded gross profit is ${money(gross)} and operating expenses are ${money(expenseTotal)}. Net result: ${money(net)}.`, type: net >= 0 ? "good" : "warning"});
        if (lowStock.length) insights.push({title: `${lowStock.length} product(s) need attention`, detail: lowStock.slice(0, 5).map(p => `${p.name} (${p.quantity} left; minimum ${p.minimumStock})`).join(" • "), type: "warning"});
        else insights.push({title: "Stock levels", detail: "No products are currently at or below their minimum stock level.", type: "good"});
        if (negativeMargin.length) insights.push({title: "Loss-making prices detected", detail: negativeMargin.map(p => `${p.name}: ${money(Number(p.sellingPrice) - Number(p.buyingPrice))} per unit`).join(" • "), type: "warning"});
        if (thinMargin.length) insights.push({title: "Low-margin products", detail: thinMargin.slice(0, 5).map(p => `${p.name}: ${((Number(p.sellingPrice) - Number(p.buyingPrice)) / Number(p.sellingPrice) * 100).toFixed(1)}% margin`).join(" • "), type: "info"});
        if (outstanding > 0) insights.push({title: "Unpaid credit sales", detail: `${creditSales.length} credit sale(s) have ${money(outstanding)} outstanding. This is not cash received.`, type: "warning"});
        if (revenue === 0 && products.length) insights.push({title: "No sales recorded this month", detail: "There are products in your catalogue, but no sales are recorded for the current month yet.", type: "info"});
        if (expenseTotal > gross && revenue > 0) insights.push({title: "Expenses exceed gross profit", detail: `Recorded operating expenses exceed gross profit by ${money(expenseTotal - gross)}. Review costs and pricing.`, type: "warning"});
    }

    container.innerHTML = insights.map(item => `
        <div class="list-row health-row health-${item.type}">
            <div><strong>${safe(item.title)}</strong><div class="muted">${safe(item.detail)}</div></div>
        </div>
    `).join("");
}

function renderHelpPage() {
    let page = $("#Help");
    if (!page) {
        page = document.createElement("section");
        page.id = "Help";
        page.className = "page";
        $("#appContent").appendChild(page);
    }
    page.innerHTML = `
        <div class="page-heading"><div><h1>ShopWeb Help Centre</h1><p>Guides for using the main parts of your shop management system.</p></div></div>
        <div class="panel help-panel">
            <h2>Getting started</h2>
            <ol><li>Open Settings and enter your shop details.</li><li>Register products in Products, including buying cost, selling price and opening quantity.</li><li>Use Inventory to record later stock purchases and restocking.</li><li>Use Point of Sale to add products to a cart and complete sales.</li><li>Record rent, electricity, transport and other running costs in Expenses.</li><li>Use Reports and the Dashboard to review recorded performance.</li></ol>
        </div>
        <div class="panel section-gap help-panel"><h2>Understanding the numbers</h2>
            <p><strong>Sales revenue:</strong> money charged for goods sold, before considering whether a credit customer has paid.</p>
            <p><strong>COGS:</strong> the recorded cost of the products that were sold.</p>
            <p><strong>Gross profit:</strong> sales revenue minus COGS.</p>
            <p><strong>Net result:</strong> gross profit minus recorded operating expenses. It is only as complete as the records entered.</p>
            <p><strong>Inventory value:</strong> the estimated cost value of unsold stock. Stock purchases are not treated as operating expenses.</p>
        </div>
        <div class="panel section-gap help-panel"><h2>Important reminders</h2>
            <ul><li>Use Inventory—not product editing—to change stock quantities.</li><li>Record every stock purchase so the average unit cost remains meaningful.</li><li>Credit sales are outstanding until payment is collected; do not treat them as cash received.</li><li>Download a data backup regularly. This browser prototype stores data on this device only.</li><li>Do not clear browser storage unless you have a backup.</li></ul>
        </div>
    `;
}

// Refresh the new insight panel whenever the dashboard is recalculated.
const originalRenderDashboard = renderDashboard;
renderDashboard = function () {
    originalRenderDashboard();
    renderBusinessHealth();
};


initialize();