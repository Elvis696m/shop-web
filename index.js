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

function getProducts() {
    return read(STORAGE.products, []);
}

function getSales() {
    return read(STORAGE.sales, []);
}

function getMovements() {
    return read(STORAGE.movements, []);
}

function getCustomers() {
    return read(STORAGE.customers, []);
}

function getEmployees() {
    return read(STORAGE.employees, []);
}

function getExpenses() {
    return read(STORAGE.expenses, []);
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
    return new Date().toISOString().slice(0, 10);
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

        reports: runReport,

        settings: loadSettingsForm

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

productForm.addEventListener("submit", event => {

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
        !name ||
        !category ||
        buying <= 0 ||
        selling <= 0 ||
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        !Number.isInteger(minimum) ||
        minimum < 0
    ) {

        setMessage(
            "#formMessage",
            "Please enter valid product details."
        );

        return;

    }

    if (editId) {

        const product = products.find(
            item => String(item.id) === String(editId)
        );

        if (!product) return;

        product.name = name;
        product.category = category;
        product.buyingPrice = buying;
        product.sellingPrice = selling;
        product.minimumStock = minimum;

        setMessage(
            "#formMessage",
            "Product details updated. Use Inventory to change stock.",
            true
        );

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

        setMessage(
            "#formMessage",
            "Product saved successfully.",
            true
        );

    }

    write(STORAGE.products, products);

    productForm.reset();

    $("#editingProductId").value = "";

    renderProducts();

    renderProductSummary();

    renderDashboard();

    loadPOSOptions();

    loadRestockOptions();

    if (!editId) {
        productForm.classList.add("hidden");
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

        $("#minimumStock").value = product.minimumStock;

        $("#productFormTitle").textContent = "Edit Product Details";

        productForm.classList.remove("hidden");

        productForm.scrollIntoView({
            behavior: "smooth"
        });

    }

    if (archive) {

        const products = getProducts();

        const product = products.find(
            item => String(item.id) === archive.dataset.archiveProduct
        );

        if (!product) return;

        if (!confirm(`Archive ${product.name}?`)) return;

        product.active = false;

        write(STORAGE.products, products);

        renderProducts();

        renderProductSummary();

        loadPOSOptions();

        loadRestockOptions();

        renderDashboard();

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

$("#checkoutBtn").addEventListener("click", () => {

    if (!cart.length) {

        setMessage("#posMessage", "Your cart is empty.");

        return;

    }

    const products = getProducts();

    // Validate all stock before processing the sale.

    for (const item of cart) {

        const product = products.find(
            p => String(p.id) === String(item.productId)
        );

        if (
            !product ||
            product.active === false ||
            Number(product.quantity) < item.quantity
        ) {

            setMessage(
                "#posMessage",
                `Stock changed for ${item.name}. Review your cart.`
            );

            loadPOSOptions();

            return;

        }

    }

    const customerId = $("#posCustomer").value || null;

    const customer = getCustomers().find(
        c => String(c.id) === String(customerId)
    );

    const items = cart.map(item => ({

        productId: item.productId,

        productName: item.name,

        quantity: item.quantity,

        sellingPrice: item.sellingPrice,

        unitCost: item.unitCost,

        revenue: item.quantity * item.sellingPrice,

        cost: item.quantity * item.unitCost,

        grossProfit:
            item.quantity *
            (item.sellingPrice - item.unitCost)

    }));

    const revenue = sum(items, item => item.revenue);

    const cogs = sum(items, item => item.cost);

    const grossProfit = revenue - cogs;

    const sale = {

        id: uid(),

        date: new Date().toISOString(),

        customerId,

        customerName: customer
            ? customer.name
            : "Walk-in",

        paymentMethod: $("#paymentMethod").value,

        items,

        revenue,

        costOfGoodsSold: cogs,

        grossProfit

    };

    // Reduce stock.

    cart.forEach(item => {

        const product = products.find(
            p => String(p.id) === String(item.productId)
        );

        product.quantity =
            Number(product.quantity) - item.quantity;

    });

    // Record stock movements.

    const movements = getMovements();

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

    loadPOSOptions();

    renderSalesHistory();

    renderProducts();

    renderProductSummary();

    renderInventory();

    renderDashboard();

    runReport();

    setMessage(
        "#posMessage",
        `Sale completed! Revenue: ${money(revenue)} | Gross profit: ${money(grossProfit)}`,
        true
    );

});

function renderSalesHistory() {

    const body = $("#salesHistoryBody");

    const sales = getSales().slice(0, 20);

    if (!sales.length) {

        body.innerHTML = emptyRow(8, "No sales recorded yet.");

        return;

    }

    body.innerHTML = sales.map(sale => `

        <tr>

            <td>${safe(String(sale.id).slice(-10))}</td>

            <td>${dateText(sale.date)}</td>

            <td>${safe(sale.customerName || "Walk-in")}</td>

            <td>${safe(sale.paymentMethod || "—")}</td>

            <td>${sum(sale.items || [], item => item.quantity)}</td>

            <td>${money(sale.revenue)}</td>

            <td>${money(sale.costOfGoodsSold)}</td>

            <td>${money(sale.grossProfit)}</td>

        </tr>

    `).join("");

}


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

$("#restockForm").addEventListener("submit", event => {

    event.preventDefault();

    const id = $("#restockProduct").value;

    const quantity = Number($("#restockQuantity").value);

    const cost = Number($("#restockUnitCost").value);

    const products = getProducts();

    const product = products.find(
        item => String(item.id) === String(id)
    );

    if (
        !product ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        cost <= 0
    ) {

        setMessage(
            "#restockMessage",
            "Enter a product, valid quantity and unit cost."
        );

        return;

    }

    // Weighted-average unit cost.

    const oldQuantity = Number(product.quantity);

    const oldCost = Number(product.buyingPrice);

    const newAverageCost =
        (
            oldQuantity * oldCost +
            quantity * cost
        ) /
        (oldQuantity + quantity);

    product.buyingPrice = newAverageCost;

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

        note:
            $("#restockSupplier").value.trim() ||
            "Supplier not specified"

    });

    write(STORAGE.products, products);

    write(STORAGE.movements, movements);

    $("#restockForm").reset();

    setMessage(
        "#restockMessage",
        `${quantity} units added. New average unit cost: ${money(product.buyingPrice)}.`,
        true
    );

    renderInventory();

    renderProducts();

    renderProductSummary();

    renderDashboard();

    loadPOSOptions();

    loadRestockOptions();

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

$("#customerForm").addEventListener("submit", event => {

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
        : emptyRow(6, "No customers found.");

}

$("#customerTableBody").addEventListener("click", event => {

    const button = event.target.closest("[data-delete-customer]");

    if (!button) return;

    if (!confirm("Delete this customer record?")) return;

    const customers = getCustomers().filter(
        customer => String(customer.id) !== button.dataset.deleteCustomer
    );

    write(STORAGE.customers, customers);

    renderCustomers();

    loadPOSOptions();

});


// ==========================================
// 7. EMPLOYEE MANAGEMENT
// ==========================================

$("#employeeForm").addEventListener("submit", event => {

    event.preventDefault();

    const employees = getEmployees();

    employees.push({

        id: uid(),

        name: $("#employeeName").value.trim(),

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

$("#employeeTableBody").addEventListener("click", event => {

    const button = event.target.closest("[data-delete-employee]");

    if (!button) return;

    if (!confirm("Delete this employee record?")) return;

    const employees = getEmployees().filter(
        employee => String(employee.id) !== button.dataset.deleteEmployee
    );

    write(STORAGE.employees, employees);

    renderEmployees();

});


// ==========================================
// 8. EXPENSE MANAGEMENT
// ==========================================

$("#expenseDate").value = todayISO();

$("#expenseForm").addEventListener("submit", event => {

    event.preventDefault();

    const amount = Number($("#expenseAmount").value);

    const date = $("#expenseDate").value;

    if (amount <= 0 || !date) {

        setMessage(
            "#expenseMessage",
            "Enter a valid amount and date."
        );

        return;

    }

    const expenses = getExpenses();

    expenses.unshift({

        id: uid(),

        description: $("#expenseDescription").value.trim(),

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

$("#expenseTableBody").addEventListener("click", event => {

    const button = event.target.closest("[data-delete-expense]");

    if (!button) return;

    if (!confirm("Delete this expense record?")) return;

    const expenses = getExpenses().filter(
        expense => String(expense.id) !== button.dataset.deleteExpense
    );

    write(STORAGE.expenses, expenses);

    renderExpenses();

    renderDashboard();

    runReport();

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

        const key = date.toISOString().slice(0, 10);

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

function initialize() {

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

initialize();

/* SHOPWEB CONTROL CENTRE ADD-ON
   Paste this entire block at the VERY END of index.js,
   immediately after initialize();
*/

(() => {
  "use strict";

  const EXTRA = {
    payments: "shopWebPayments",
    refunds: "shopWebRefunds",
    reconciliations: "shopWebReconciliations",
    audit: "shopWebAudit"
  };

  const $x = (s, root = document) => root.querySelector(s);

  const readX = (key, fallback = []) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };

  const writeX = (key, value) =>
    localStorage.setItem(key, JSON.stringify(value));

  const num = value => Number(value || 0);
  const cash = value => money(num(value));
  const esc = value => safe(value);
  const dateKey = () => todayISO();
  const stamp = () => new Date().toISOString();
  const id = () => uid();

  function audit(action, detail) {
    const rows = readX(EXTRA.audit);

    rows.unshift({
      id: id(),
      date: stamp(),
      action,
      detail
    });

    writeX(EXTRA.audit, rows.slice(0, 1000));
  }

  const notify = (selector, message, ok = true) => {
    const el = $x(selector);

    if (!el) return;

    el.textContent = message;
    el.style.color = ok ? "#15803d" : "#dc2626";
  };

  const activeProducts = () =>
    getProducts().filter(p => p.active !== false);

  const allSales = () => getSales();

  const dueFor = sale =>
    Math.max(
      0,
      num(
        sale.amountOutstanding ??
        (sale.paymentMethod === "Credit" ? sale.revenue : 0)
      )
    );


  // ==========================================
  // 1. CREATE BUSINESS CONTROL CENTRE
  // ==========================================

  function ensureControlCentre() {

    const nav = $x("#sideBar nav");

    if (
      nav &&
      !$x('#sideBar nav a[href="#controlCentre"]')
    ) {

      const a = document.createElement("a");

      a.href = "#controlCentre";
      a.textContent = "Business Control Centre";

      nav.appendChild(a);

      a.addEventListener("click", e => {

        e.preventDefault();

        document.querySelectorAll(".page").forEach(p => {
          p.classList.toggle(
            "active",
            p.id === "controlCentre"
          );
        });

        document.querySelectorAll("#sideBar nav a").forEach(n => {
          n.classList.toggle("active-link", n === a);
        });

        history.replaceState(null, "", "#controlCentre");

        renderControlCentre();

        if (innerWidth < 750) {
          $x("#sideBar")?.classList.add("hidden");
        }

      });

    }


    if (!$x("#controlCentre")) {

      const section = document.createElement("section");

      section.id = "controlCentre";
      section.className = "page";

      section.innerHTML = `

        <div class="page-heading">
          <div>
            <h1>Business Control Centre</h1>
            <p>
              Receivables, stock control, refunds,
              cash reconciliation and audit history.
            </p>
          </div>
        </div>

        <div class="product-summary" id="ccSummary"></div>


        <!-- CUSTOMER PAYMENTS -->

        <div class="panel section-gap">

          <h2>Collect a customer payment</h2>

          <form id="ccPaymentForm" class="form-grid">

            <div>
              <label for="ccPaymentSale">Credit sale</label>
              <select id="ccPaymentSale" required></select>
            </div>

            <div>
              <label for="ccPaymentAmount">Amount received</label>
              <input
                id="ccPaymentAmount"
                type="number"
                min="0.01"
                step="0.01"
                required
              >
            </div>

            <div>
              <label for="ccPaymentMethod">Received through</label>

              <select id="ccPaymentMethod">
                <option>Cash</option>
                <option>M-Pesa</option>
                <option>Card</option>
                <option>Bank</option>
              </select>
            </div>

            <div>
              <label for="ccPaymentDate">Date received</label>
              <input
                id="ccPaymentDate"
                type="date"
                required
              >
            </div>

            <div class="form-buttons full-width">
              <button class="primary-btn" type="submit">
                Record payment
              </button>
            </div>

            <p id="ccPaymentMessage" class="full-width"></p>

          </form>

        </div>


        <!-- RECEIVABLES -->

        <div class="panel section-gap">

          <h2>Outstanding customer balances</h2>

          <div class="table-container">

            <table>

              <thead>
                <tr>
                  <th>Sale</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Sale total</th>
                  <th>Received</th>
                  <th>Balance</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody id="ccReceivables"></tbody>

            </table>

          </div>

        </div>


        <!-- STOCKTAKE -->

        <div class="panel section-gap">

          <h2>Stock adjustment / stocktake</h2>

          <p class="muted">
            Use this for damaged, expired, missing or found stock.
            Adjustments are recorded in the movement history
            and audit log.
          </p>

          <form id="ccStockForm" class="form-grid">

            <div>
              <label for="ccStockProduct">Product</label>
              <select id="ccStockProduct" required></select>
            </div>

            <div>
              <label for="ccPhysicalQty">
                Physical quantity counted
              </label>

              <input
                id="ccPhysicalQty"
                type="number"
                min="0"
                step="1"
                required
              >
            </div>

            <div>
              <label for="ccStockReason">Reason</label>

              <select id="ccStockReason">
                <option>Stocktake correction</option>
                <option>Damaged goods</option>
                <option>Expired goods</option>
                <option>Missing / stolen</option>
                <option>Found stock</option>
                <option>Other</option>
              </select>
            </div>

            <div>
              <label for="ccStockNote">Note / reference</label>

              <input
                id="ccStockNote"
                maxlength="160"
                placeholder="Optional details"
              >
            </div>

            <div class="form-buttons full-width">
              <button class="primary-btn" type="submit">
                Apply stock count
              </button>
            </div>

            <p id="ccStockMessage" class="full-width"></p>

          </form>

        </div>


        <!-- RETURNS -->

        <div class="panel section-gap">

          <h2>Record a sale return / refund</h2>

          <p class="muted">
            Returned quantities are added back to stock.
            Refunds reduce recorded sales and gross profit
            using the original sale price and cost.
          </p>

          <form id="ccRefundForm" class="form-grid">

            <div>
              <label for="ccRefundSale">Sale</label>
              <select id="ccRefundSale" required></select>
            </div>

            <div>
              <label for="ccRefundItem">Product in sale</label>
              <select id="ccRefundItem" required></select>
            </div>

            <div>
              <label for="ccRefundQty">Quantity returned</label>

              <input
                id="ccRefundQty"
                type="number"
                min="1"
                step="1"
                required
              >
            </div>

            <div>
              <label for="ccRefundReason">Reason</label>

              <input
                id="ccRefundReason"
                maxlength="160"
                required
                placeholder="e.g. damaged / customer returned"
              >
            </div>

            <div>
              <label for="ccRefundMethod">Refund method</label>

              <select id="ccRefundMethod">
                <option>Cash</option>
                <option>M-Pesa</option>
                <option>Card</option>
                <option>Credit note</option>
              </select>
            </div>

            <div class="form-buttons full-width">
              <button class="primary-btn" type="submit">
                Record return / refund
              </button>
            </div>

            <p id="ccRefundMessage" class="full-width"></p>

          </form>

        </div>


        <!-- CASH RECONCILIATION -->

        <div class="panel section-gap">

          <h2>Daily cash reconciliation</h2>

          <p class="muted">
            Compares expected cash from cash sales and recorded
            cash credit repayments against physical cash counted.
            This is not a bank or M-Pesa statement import.
          </p>

          <form id="ccReconForm" class="form-grid">

            <div>
              <label for="ccReconDate">Business date</label>
              <input
                id="ccReconDate"
                type="date"
                required
              >
            </div>

            <div>
              <label for="ccCashCounted">
                Physical cash counted
              </label>

              <input
                id="ccCashCounted"
                type="number"
                min="0"
                step="0.01"
                required
              >
            </div>

            <div>
              <label for="ccCashNote">Note</label>

              <input
                id="ccCashNote"
                maxlength="160"
                placeholder="Optional explanation"
              >
            </div>

            <div class="form-buttons full-width">
              <button class="primary-btn" type="submit">
                Save reconciliation
              </button>
            </div>

            <p id="ccReconMessage" class="full-width"></p>

          </form>

          <div id="ccReconResult" class="info-box"></div>

        </div>


        <!-- RECONCILIATION HISTORY -->

        <div class="panel section-gap">

          <h2>Reconciliation history</h2>

          <div class="table-container">

            <table>

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Expected cash</th>
                  <th>Counted cash</th>
                  <th>Difference</th>
                  <th>Note</th>
                </tr>
              </thead>

              <tbody id="ccReconHistory"></tbody>

            </table>

          </div>

        </div>


        <!-- AUDIT TRAIL -->

        <div class="panel section-gap">

          <h2>Audit trail</h2>

          <div class="table-container">

            <table>

              <thead>
                <tr>
                  <th>Date</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>

              <tbody id="ccAuditBody"></tbody>

            </table>

          </div>

        </div>


        <!-- RESTORE -->

        <div class="panel section-gap">

          <h2>Data restore</h2>

          <p class="muted">
            Restoring a backup replaces current ShopWeb records
            in this browser. Export a fresh backup first.
          </p>

          <input
            type="file"
            id="ccRestoreFile"
            accept="application/json,.json"
          >

          <button
            id="ccRestoreBtn"
            class="secondary-btn"
            type="button"
          >
            Restore selected backup
          </button>

          <p id="ccRestoreMessage"></p>

        </div>

      `;

      $x("#appContent").appendChild(section);

      installControlStyles();
      bindControlForms();

    }

  }


  // ==========================================
  // 2. CONTROL CENTRE STYLING
  // ==========================================

  function installControlStyles() {

    if ($x("#controlCentreStyles")) return;

    const style = document.createElement("style");

    style.id = "controlCentreStyles";

    style.textContent = `

      #controlCentre .cc-pill {
        display: inline-block;
        padding: 4px 9px;
        border-radius: 20px;
        background: #e0f2fe;
        color: #075985;
        font-size: 12px;
        font-weight: 700;
      }

      #controlCentre .cc-good {
        color: #15803d;
        font-weight: 700;
      }

      #controlCentre .cc-bad {
        color: #dc2626;
        font-weight: 700;
      }

      #controlCentre .cc-kpi {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        padding: 16px;
        min-width: 0;
      }

      #controlCentre .cc-kpi h3 {
        font-size: 13px;
        margin: 0 0 8px;
        color: #64748b;
      }

      #controlCentre .cc-kpi p {
        font-size: 20px;
        font-weight: 800;
        margin: 0;
        overflow-wrap: anywhere;
      }

      #controlCentre .cc-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 10px;
      }

      #controlCentre button {
        cursor: pointer;
      }

      #controlCentre .info-box {
        margin-top: 12px;
      }

    `;

    document.head.appendChild(style);

  }


  // ==========================================
  // 3. CUSTOMER PAYMENT COLLECTION
  // ==========================================

  function bindControlForms() {

    $x("#ccPaymentForm").addEventListener("submit", e => {

      e.preventDefault();

      const saleId = $x("#ccPaymentSale").value;

      const amount = num(
        $x("#ccPaymentAmount").value
      );

      const sales = getSales();

      const sale = sales.find(
        s => String(s.id) === String(saleId)
      );

      if (
        !sale ||
        !Number.isFinite(amount) ||
        amount <= 0
      ) {

        return notify(
          "#ccPaymentMessage",
          "Select a credit sale and enter a valid amount.",
          false
        );

      }

      const due = dueFor(sale);

      if (amount > due + 0.00001) {

        return notify(
          "#ccPaymentMessage",
          `Payment exceeds the outstanding balance of ${cash(due)}.`,
          false
        );

      }

      const method = $x("#ccPaymentMethod").value;

      const date =
        $x("#ccPaymentDate").value || dateKey();

      sale.amountReceived =
        num(sale.amountReceived) + amount;

      sale.amountOutstanding =
        Math.max(0, due - amount);

      sale.paymentStatus =
        sale.amountOutstanding <= 0.00001
          ? "Paid"
          : "Partially paid";

      sale.lastPaymentDate = date;

      const payments = readX(EXTRA.payments);

      payments.unshift({
        id: id(),
        saleId: sale.id,
        date: new Date(`${date}T12:00:00`).toISOString(),
        amount,
        method
      });

      writeX(EXTRA.payments, payments);

      write(STORAGE.sales, sales);

      audit(
        "Customer payment",
        `${sale.customerName || "Customer"} paid ${cash(amount)} for sale ${sale.id} via ${method}. Balance: ${cash(sale.amountOutstanding)}.`
      );

      $x("#ccPaymentForm").reset();

      $x("#ccPaymentDate").value = dateKey();

      notify(
        "#ccPaymentMessage",
        `Payment recorded. Remaining balance: ${cash(sale.amountOutstanding)}.`
      );

      renderControlCentre();
      renderDashboard();
      runReport();

    });


    // ==========================================
    // 4. STOCK ADJUSTMENTS
    // ==========================================

    $x("#ccStockForm").addEventListener("submit", e => {

      e.preventDefault();

      const productId = $x("#ccStockProduct").value;

      const physical = Number(
        $x("#ccPhysicalQty").value
      );

      const products = getProducts();

      const product = products.find(
        p => String(p.id) === String(productId)
      );

      if (
        !product ||
        !Number.isInteger(physical) ||
        physical < 0
      ) {

        return notify(
          "#ccStockMessage",
          "Select a product and enter a whole-number count of zero or more.",
          false
        );

      }

      const before = num(product.quantity);

      const delta = physical - before;

      if (delta === 0) {

        return notify(
          "#ccStockMessage",
          "Count matches the recorded stock. No adjustment was needed."
        );

      }

      const reason = $x("#ccStockReason").value;

      const note = $x("#ccStockNote").value.trim();

      product.quantity = physical;

      const movements = getMovements();

      movements.unshift({

        id: id(),
        date: stamp(),
        productId: product.id,
        productName: product.name,
        type: "Stock adjustment",
        quantity: delta,
        unitCost: num(product.buyingPrice),

        note:
          `${reason}${note ? ` — ${note}` : ""}; before ${before}, counted ${physical}`

      });

      write(STORAGE.products, products);

      write(STORAGE.movements, movements);

      audit(
        "Stock adjustment",
        `${product.name}: ${before} → ${physical} (${delta > 0 ? "+" : ""}${delta}); ${reason}${note ? `; ${note}` : ""}.`
      );

      notify(
        "#ccStockMessage",
        `${product.name} stock adjusted by ${delta > 0 ? "+" : ""}${delta}. New quantity: ${physical}.`
      );

      $x("#ccStockForm").reset();

      renderControlCentre();
      renderInventory();
      renderProducts();
      renderProductSummary();
      renderDashboard();

    });


    // ==========================================
    // 5. REFUNDS AND RETURNS
    // ==========================================

    $x("#ccRefundSale").addEventListener(
      "change",
      loadRefundItems
    );

    $x("#ccRefundForm").addEventListener("submit", e => {

      e.preventDefault();

      const sales = getSales();

      const sale = sales.find(
        s => String(s.id) === String(
          $x("#ccRefundSale").value
        )
      );

      if (!sale) {

        return notify(
          "#ccRefundMessage",
          "Select a valid sale.",
          false
        );

      }

      const item = (sale.items || []).find(
        i => String(i.productId) === String(
          $x("#ccRefundItem").value
        )
      );

      const qty = Number(
        $x("#ccRefundQty").value
      );

      if (
        !item ||
        !Number.isInteger(qty) ||
        qty < 1
      ) {

        return notify(
          "#ccRefundMessage",
          "Select an item and enter a valid return quantity.",
          false
        );

      }

      const already = sum(
        readX(EXTRA.refunds).filter(
          r =>
            String(r.saleId) === String(sale.id) &&
            String(r.productId) === String(item.productId)
        ),
        r => r.quantity
      );

      const remaining =
        num(item.quantity) - already;

      if (qty > remaining) {

        return notify(
          "#ccRefundMessage",
          `Only ${remaining} unit(s) remain eligible for return from this sale.`,
          false
        );

      }

      const unitPrice = num(item.sellingPrice);

      const unitCost = num(item.unitCost);

      const refundAmount = unitPrice * qty;

      const costValue = unitCost * qty;

      const reason =
        $x("#ccRefundReason").value.trim();

      const method =
        $x("#ccRefundMethod").value;

      const refund = {

        id: id(),
        saleId: sale.id,
        productId: item.productId,
        productName: item.productName || item.name,
        quantity: qty,
        amount: refundAmount,
        cost: costValue,
        grossProfitReduction: refundAmount - costValue,
        reason,
        method,
        date: stamp()

      };

      const refunds = readX(EXTRA.refunds);

      refunds.unshift(refund);

      writeX(EXTRA.refunds, refunds);


      // Restore returned stock.

      const products = getProducts();

      const product = products.find(
        p => String(p.id) === String(item.productId)
      );

      if (product) {

        product.quantity = num(product.quantity) + qty;

        const movements = getMovements();

        movements.unshift({

          id: id(),
          date: refund.date,
          productId: product.id,
          productName: product.name,
          type: "Customer return",
          quantity: qty,
          unitCost,

          note:
            `Refund ${refund.id}; sale ${sale.id}; ${reason}`

        });

        write(STORAGE.products, products);

        write(STORAGE.movements, movements);

      }


      // Preserve original sale values.
      // Store return-adjusted values separately.

      sale.refundedRevenue =
        num(sale.refundedRevenue) + refundAmount;

      sale.refundedCOGS =
        num(sale.refundedCOGS) + costValue;

      sale.netRevenue =
        Math.max(0, num(sale.revenue) - sale.refundedRevenue);

      sale.netCOGS =
        Math.max(
          0,
          num(sale.costOfGoodsSold ?? sale.cogs) -
          sale.refundedCOGS
        );

      sale.netGrossProfit =
        sale.netRevenue - sale.netCOGS;


      // A credit refund reduces the amount owed.

      if (sale.paymentMethod === "Credit") {

        sale.amountOutstanding =
          Math.max(0, dueFor(sale) - refundAmount);

        sale.amountReceived =
          Math.max(0, num(sale.amountReceived));

        sale.paymentStatus =
          sale.amountOutstanding <= 0.00001
            ? "Paid"
            : (
                sale.amountReceived > 0
                  ? "Partially paid"
                  : "Unpaid"
              );

      }

      write(STORAGE.sales, sales);

      audit(
        "Sale return / refund",
        `${qty} × ${item.productName || item.name} from sale ${sale.id}; refund ${cash(refundAmount)} via ${method}; ${reason}.`
      );

      notify(
        "#ccRefundMessage",
        `Return recorded. ${qty} unit(s) added to stock. Refund value: ${cash(refundAmount)}.`
      );

      $x("#ccRefundForm").reset();

      renderControlCentre();
      renderInventory();
      renderProducts();
      renderProductSummary();
      renderDashboard();
      runReport();

    });


    // ==========================================
    // 6. CASH RECONCILIATION
    // ==========================================

    $x("#ccReconForm").addEventListener("submit", e => {

      e.preventDefault();

      const date =
        $x("#ccReconDate").value || dateKey();

      const counted = num(
        $x("#ccCashCounted").value
      );

      if (counted < 0) {

        return notify(
          "#ccReconMessage",
          "Counted cash cannot be negative.",
          false
        );

      }

      const expectedSales = sum(

        getSales().filter(
          s =>
            String(s.date || "").slice(0, 10) === date &&
            s.paymentMethod === "Cash"
        ),

        s =>
          Math.max(
            0,
            num(s.revenue) - num(s.refundedRevenue)
          )

      );


      const expectedPayments = sum(

        readX(EXTRA.payments).filter(
          p =>
            String(p.date || "").slice(0, 10) === date &&
            p.method === "Cash"
        ),

        p => p.amount

      );


      const cashRefunds = sum(

        readX(EXTRA.refunds).filter(
          r =>
            String(r.date || "").slice(0, 10) === date &&
            r.method === "Cash"
        ),

        r => r.amount

      );


      const expected = Math.max(
        0,
        expectedSales + expectedPayments - cashRefunds
      );

      const difference = counted - expected;

      const row = {

        id: id(),
        date,
        expected,
        counted,
        difference,
        note: $x("#ccCashNote").value.trim(),
        createdAt: stamp()

      };

      const rows = readX(EXTRA.reconciliations);

      rows.unshift(row);

      writeX(EXTRA.reconciliations, rows);

      audit(
        "Cash reconciliation",
        `${date}: expected ${cash(expected)}, counted ${cash(counted)}, difference ${cash(difference)}.`
      );

      notify(
        "#ccReconMessage",
        `Reconciliation saved. Difference: ${cash(difference)} (${difference === 0 ? "balanced" : difference > 0 ? "surplus" : "shortage"}).`
      );

      renderControlCentre();

    });


    // ==========================================
    // 7. BACKUP RESTORE
    // ==========================================

    $x("#ccRestoreBtn").addEventListener("click", async () => {

      const file = $x("#ccRestoreFile").files[0];

      if (!file) {

        return notify(
          "#ccRestoreMessage",
          "Choose a JSON backup file first.",
          false
        );

      }

      if (
        !confirm(
          "This will replace current ShopWeb records in this browser. Continue only if you have exported a backup of the current data."
        )
      ) return;

      try {

        const data = JSON.parse(await file.text());

        const required = [
          "products",
          "sales",
          "movements",
          "customers",
          "employees",
          "expenses",
          "settings"
        ];

        if (
          !required.every(
            k => Object.prototype.hasOwnProperty.call(data, k)
          )
        ) {

          throw new Error(
            "This file does not look like a complete ShopWeb backup."
          );

        }

        write(STORAGE.products, data.products);
        write(STORAGE.sales, data.sales);
        write(STORAGE.movements, data.movements);
        write(STORAGE.customers, data.customers);
        write(STORAGE.employees, data.employees);
        write(STORAGE.expenses, data.expenses);
        write(STORAGE.settings, data.settings);

        writeX(EXTRA.payments, data.payments || []);
        writeX(EXTRA.refunds, data.refunds || []);
        writeX(EXTRA.reconciliations, data.reconciliations || []);
        writeX(EXTRA.audit, data.audit || []);

        alert(
          "ShopWeb backup restored. The page will reload."
        );

        location.reload();

      } catch (err) {

        notify(
          "#ccRestoreMessage",
          err.message || "Could not read this backup.",
          false
        );

      }

    });

  }


  // ==========================================
  // 8. LOAD PRODUCTS IN REFUND FORM
  // ==========================================

  function loadRefundItems() {

    const sale = getSales().find(
      s => String(s.id) === String(
        $x("#ccRefundSale").value
      )
    );

    const select = $x("#ccRefundItem");

    if (!select) return;

    if (!sale) {

      select.innerHTML =
        '<option value="">Select a sale first</option>';

      return;

    }

    const refunds = readX(EXTRA.refunds);

    select.innerHTML =
      '<option value="">Choose returned product</option>' +

      (sale.items || []).map(item => {

        const used = sum(

          refunds.filter(
            r =>
              String(r.saleId) === String(sale.id) &&
              String(r.productId) === String(item.productId)
          ),

          r => r.quantity

        );

        const left =
          num(item.quantity) - used;

        return left > 0
          ? `
            <option value="${esc(item.productId)}">
              ${esc(item.productName || item.name)}
              — ${left} eligible
            </option>
          `
          : "";

      }).join("");

  }


  // ==========================================
  // 9. RENDER CONTROL CENTRE
  // ==========================================

  function renderControlCentre() {

    ensureControlCentre();

    const sales = getSales();

    const outstandingSales = sales.filter(
      s => dueFor(s) > 0.00001
    );

    const outstanding = sum(
      outstandingSales,
      dueFor
    );

    const payments = readX(EXTRA.payments);

    const refunds = readX(EXTRA.refunds);

    const products = activeProducts();

    const low = products.filter(
      p => num(p.quantity) <= num(p.minimumStock)
    ).length;


    // SUMMARY CARDS

    const summary = $x("#ccSummary");

    summary.innerHTML = [

      ["Outstanding credit", cash(outstanding)],

      ["Unpaid / part-paid sales", outstandingSales.length],

      ["Active products", products.length],

      ["Low-stock products", low],

      ["Payments collected", cash(
        sum(payments, p => p.amount)
      )],

      ["Refunds recorded", cash(
        sum(refunds, r => r.amount)
      )]

    ].map(([label, value]) => `

      <div class="cc-kpi">
        <h3>${esc(label)}</h3>
        <p>${esc(value)}</p>
      </div>

    `).join("");


    // CREDIT SALE SELECTOR

    const dueSelect = $x("#ccPaymentSale");

    dueSelect.innerHTML =
      '<option value="">Choose outstanding sale</option>' +

      outstandingSales.map(s => `

        <option value="${esc(s.id)}">

          ${esc(String(s.id).slice(-8))}
          —
          ${esc(s.customerName || "Customer")}
          —
          due ${esc(cash(dueFor(s)))}

        </option>

      `).join("");


    $x("#ccPaymentDate").value = dateKey();


    // STOCK SELECTOR

    $x("#ccStockProduct").innerHTML =
      '<option value="">Choose product</option>' +

      products.map(p => `

        <option value="${esc(p.id)}">
          ${esc(p.name)}
          — recorded ${num(p.quantity)}
        </option>

      `).join("");


    // REFUND SALE SELECTOR

    const refundSale = $x("#ccRefundSale");

    const previousRefundSale = refundSale.value;

    refundSale.innerHTML =
      '<option value="">Choose sale</option>' +

      sales
        .filter(s =>
          (s.items || []).some(i => num(i.quantity) > 0)
        )
        .map(s => `

          <option value="${esc(s.id)}">

            ${esc(String(s.id).slice(-8))}
            —
            ${esc(s.customerName || "Walk-in")}
            —
            ${esc(dateText(s.date))}

          </option>

        `).join("");


    if (
      sales.some(
        s => String(s.id) === String(previousRefundSale)
      )
    ) {

      refundSale.value = previousRefundSale;

    }

    loadRefundItems();


    // RECEIVABLES TABLE

    $x("#ccReceivables").innerHTML =
      outstandingSales.length

        ? outstandingSales.map(s => {

            const received = num(s.amountReceived);

            return `

              <tr>

                <td>${esc(String(s.id).slice(-8))}</td>

                <td>${esc(dateText(s.date))}</td>

                <td>${esc(s.customerName || "Customer")}</td>

                <td>${cash(s.revenue)}</td>

                <td>${cash(received)}</td>

                <td class="cc-bad">
                  ${cash(dueFor(s))}
                </td>

                <td>
                  <span class="cc-pill">
                    ${esc(
                      s.paymentStatus ||
                      (received ? "Partially paid" : "Unpaid")
                    )}
                  </span>
                </td>

              </tr>

            `;

          }).join("")

        : `
          <tr>
            <td colspan="7">
              No outstanding customer balances.
            </td>
          </tr>
        `;


    // RECONCILIATION HISTORY

    $x("#ccReconDate").value = dateKey();

    const reconRows = readX(EXTRA.reconciliations);

    $x("#ccReconHistory").innerHTML =

      reconRows.length

        ? reconRows.slice(0, 50).map(r => `

            <tr>

              <td>${esc(r.date)}</td>

              <td>${cash(r.expected)}</td>

              <td>${cash(r.counted)}</td>

              <td class="${
                num(r.difference) < 0
                  ? "cc-bad"
                  : "cc-good"
              }">
                ${cash(r.difference)}
              </td>

              <td>${esc(r.note || "—")}</td>

            </tr>

          `).join("")

        : `
          <tr>
            <td colspan="5">
              No reconciliations recorded.
            </td>
          </tr>
        `;


    // AUDIT TRAIL

    $x("#ccAuditBody").innerHTML =

      readX(EXTRA.audit)
        .slice(0, 100)
        .map(r => `

          <tr>

            <td>${esc(dateText(r.date))}</td>

            <td>${esc(r.action)}</td>

            <td>${esc(r.detail)}</td>

          </tr>

        `).join("")

      || `
        <tr>
          <td colspan="3">
            No audit events recorded yet.
          </td>
        </tr>
      `;


    const last = reconRows[0];

    $x("#ccReconResult").textContent = last

      ? `Latest: ${last.date} — expected ${cash(last.expected)}, counted ${cash(last.counted)}, difference ${cash(last.difference)}.`

      : "No reconciliation has been saved yet.";

  }


  // ==========================================
  // 10. EXTENDED BACKUP
  // ==========================================

  const backupButton = $x("#backupDataBtn");

  if (backupButton) {

    // Replace original click handler.
    // One click now creates one complete backup.

    const replacement = backupButton.cloneNode(true);

    backupButton.parentNode.replaceChild(
      replacement,
      backupButton
    );

    replacement.addEventListener("click", () => {

      const data = {

        products: getProducts(),

        sales: getSales(),

        movements: getMovements(),

        customers: getCustomers(),

        employees: getEmployees(),

        expenses: getExpenses(),

        settings: getSettings(),

        payments: readX(EXTRA.payments),

        refunds: readX(EXTRA.refunds),

        reconciliations: readX(EXTRA.reconciliations),

        audit: readX(EXTRA.audit),

        exportedAt: stamp(),

        app: "ShopWeb"

      };

      const blob = new Blob(
        [JSON.stringify(data, null, 2)],
        { type: "application/json" }
      );

      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");

      a.href = url;
      a.download = "shopweb-full-backup.json";

      a.click();

      setTimeout(
        () => URL.revokeObjectURL(url),
        1000
      );

    });

  }


  // ==========================================
  // 11. RETURN-AWARE REPORT CALCULATIONS
  // ==========================================

  const oldSelectedReportData =
    typeof selectedReportData === "function"
      ? selectedReportData
      : null;

  if (oldSelectedReportData) {

    window.shopWebOriginalSelectedReportData =
      oldSelectedReportData;

    selectedReportData = function () {

      const data = oldSelectedReportData();

      const start =
        $x("#reportStart")?.value || "";

      const end =
        $x("#reportEnd")?.value || "";

      const refunds = readX(EXTRA.refunds).filter(
        r => isBetween(r.date, start, end)
      );

      const refundRevenue = sum(
        refunds,
        r => r.amount
      );

      const refundCost = sum(
        refunds,
        r => r.cost
      );

      data.revenue =
        Math.max(0, data.revenue - refundRevenue);

      data.cogs =
        Math.max(0, data.cogs - refundCost);

      data.gross =
        data.revenue - data.cogs;

      data.net =
        data.gross - data.expense;

      data.margin =
        data.revenue > 0
          ? data.net / data.revenue * 100
          : 0;

      data.refunds = refunds;

      return data;

    };


    const oldRunReport = runReport;

    runReport = function () {

      const start =
        $x("#reportStart")?.value || "";

      const end =
        $x("#reportEnd")?.value || "";

      if (start && end && start > end) {

        alert(
          "Report start date cannot be after the end date."
        );

        return;

      }

      oldRunReport();

    };

  }


  // ==========================================
  // 12. RETURN-AWARE DASHBOARD
  // ==========================================

  const previousDashboard = renderDashboard;

  renderDashboard = function () {

    previousDashboard();

    const today = dateKey();

    const month = today.slice(0, 7);

    const sales = getSales();

    const refunds = readX(EXTRA.refunds);


    const todaySales = sum(

      sales.filter(
        s => String(s.date || "").slice(0, 10) === today
      ),

      s => s.revenue

    );

    const todayGross = sum(

      sales.filter(
        s => String(s.date || "").slice(0, 10) === today
      ),

      s => s.grossProfit

    );

    const todayRefunds = refunds.filter(
      r => String(r.date || "").slice(0, 10) === today
    );


    const monthGross = sum(

      sales.filter(
        s => String(s.date || "").slice(0, 7) === month
      ),

      s => s.grossProfit

    );

    const monthRefunds = refunds.filter(
      r => String(r.date || "").slice(0, 7) === month
    );

    const monthExpense = sum(

      getExpenses().filter(
        e => String(e.date || "").slice(0, 7) === month
      ),

      e => e.amount

    );


    const todayNetSales =
      todaySales - sum(todayRefunds, r => r.amount);

    const todayNetProfit =
      todayGross -
      sum(todayRefunds, r => r.grossProfitReduction);

    const monthNetGross =
      monthGross -
      sum(monthRefunds, r => r.grossProfitReduction);


    if ($x("#todaySalesAmount")) {

      $x("#todaySalesAmount").textContent =
        cash(todayNetSales);

    }

    if ($x("#todayProfitAmount")) {

      $x("#todayProfitAmount").textContent =
        cash(todayNetProfit);

    }

    if ($x("#monthNetProfit")) {

      $x("#monthNetProfit").textContent =
        cash(monthNetGross - monthExpense);

    }

  };


  // ==========================================
  // 13. START CONTROL CENTRE
  // ==========================================

  ensureControlCentre();

  if (location.hash === "#controlCentre") {

    document.querySelectorAll(".page").forEach(p => {

      p.classList.toggle(
        "active",
        p.id === "controlCentre"
      );

    });

    renderControlCentre();

  }

})();
/* =====================================================
   SHOPWEB HELP CENTRE
   Add this entire block at the bottom of index.js
===================================================== */

(() => {
    "use strict";

    const HELP_ID = "Help";

    const helpTopics = [

        {
            category: "Getting Started",
            icon: "🚀",
            questions: [

                {
                    title: "What is ShopWeb?",
                    content: `
                        <p>
                            ShopWeb is a business management system
                            designed to help shop owners manage their
                            daily business activities.
                        </p>

                        <p>
                            It combines sales management, inventory,
                            customer records, employee management,
                            expenses and financial reporting.
                        </p>

                        <p>
                            Its Business Control Centre provides
                            additional tools for monitoring credit,
                            stock adjustments, refunds and cash
                            reconciliation.
                        </p>
                    `
                },

                {
                    title: "How should I start using ShopWeb?",
                    content: `
                        <ol>
                            <li>Open Settings and enter your shop details.</li>
                            <li>Add your products in Product Management.</li>
                            <li>Enter the correct buying and selling prices.</li>
                            <li>Record your available opening stock.</li>
                            <li>Start recording transactions through POS.</li>
                            <li>Record expenses whenever the business spends money.</li>
                            <li>Review your Dashboard and Reports regularly.</li>
                        </ol>

                        <p>
                            Always make sure your opening stock quantities
                            are correct before beginning normal operations.
                        </p>
                    `
                },

                {
                    title: "What does the Dashboard show?",
                    content: `
                        <p>
                            The Dashboard gives you a quick overview
                            of your business performance.
                        </p>

                        <ul>
                            <li><strong>Today's Sales:</strong> Sales recorded today.</li>
                            <li><strong>Today's Gross Profit:</strong> Sales less the cost of products sold.</li>
                            <li><strong>Total Stock Units:</strong> Total recorded product quantities.</li>
                            <li><strong>Low Stock Items:</strong> Products at or below their minimum stock levels.</li>
                            <li><strong>Monthly Net Profit:</strong> Gross profit less recorded expenses.</li>
                            <li><strong>Monthly Expenses:</strong> Business expenses recorded during the month.</li>
                        </ul>

                        <p>
                            You can also review recent transactions,
                            sales trends and low-stock alerts.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Point of Sale",
            icon: "🛒",
            questions: [

                {
                    title: "How do I make a sale?",
                    content: `
                        <ol>
                            <li>Open Point of Sale.</li>
                            <li>Select the product you want to sell.</li>
                            <li>Enter the quantity.</li>
                            <li>Confirm the selling price.</li>
                            <li>Add the product to the cart.</li>
                            <li>Repeat for additional products.</li>
                            <li>Select a customer if applicable.</li>
                            <li>Choose the payment method.</li>
                            <li>Complete checkout.</li>
                        </ol>

                        <p>
                            ShopWeb checks available stock before
                            completing the transaction.
                        </p>
                    `
                },

                {
                    title: "Which payment methods are available?",
                    content: `
                        <p>The current POS supports:</p>

                        <ul>
                            <li>Cash</li>
                            <li>M-Pesa</li>
                            <li>Card</li>
                            <li>Credit</li>
                        </ul>

                        <p>
                            Cash, M-Pesa and Card represent payment
                            methods selected during checkout.
                        </p>

                        <p>
                            Credit represents a sale where the customer
                            is expected to pay later. Outstanding credit
                            should be managed through the Business
                            Control Centre.
                        </p>

                        <p>
                            Selecting M-Pesa does not automatically
                            connect ShopWeb to Safaricom or verify
                            an actual M-Pesa transaction.
                        </p>
                    `
                },

                {
                    title: "What happens after checkout?",
                    content: `
                        <p>When a sale is completed:</p>

                        <ul>
                            <li>A sale record is created.</li>
                            <li>The sold quantities are deducted from inventory.</li>
                            <li>A stock movement is recorded.</li>
                            <li>Sales revenue and cost information are saved.</li>
                            <li>The transaction becomes available in sales history and reports.</li>
                        </ul>
                    `
                },

                {
                    title: "What is Cost of Goods Sold?",
                    content: `
                        <p>
                            Cost of Goods Sold (COGS) is the cost of
                            the products that have actually been sold.
                        </p>

                        <p><strong>Example:</strong></p>

                        <p>
                            You purchase a product for KSh 100 and sell
                            it for KSh 150.
                        </p>

                        <p>
                            Selling one unit produces:
                        </p>

                        <ul>
                            <li>Revenue: KSh 150</li>
                            <li>COGS: KSh 100</li>
                            <li>Gross profit: KSh 50</li>
                        </ul>

                        <p>
                            Unsold stock is not automatically treated
                            as an expense.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Product Management",
            icon: "📦",
            questions: [

                {
                    title: "How do I add a product?",
                    content: `
                        <ol>
                            <li>Open Products.</li>
                            <li>Enter the product name.</li>
                            <li>Select its category.</li>
                            <li>Enter the buying price.</li>
                            <li>Enter the selling price.</li>
                            <li>Enter the opening quantity.</li>
                            <li>Set the minimum stock level.</li>
                            <li>Save the product.</li>
                        </ol>

                        <p>
                            Use accurate buying and selling prices
                            because they affect profit calculations.
                        </p>
                    `
                },

                {
                    title: "How do I edit a product?",
                    content: `
                        <p>
                            Open Products, locate the product and
                            select its edit action.
                        </p>

                        <p>
                            You can update product details and pricing.
                        </p>

                        <p>
                            Stock quantities should be changed through
                            Inventory or the Stock Adjustment section
                            of the Business Control Centre.
                        </p>

                        <p>
                            This keeps stock movements easier to track.
                        </p>
                    `
                },

                {
                    title: "What is minimum stock?",
                    content: `
                        <p>
                            Minimum stock is the quantity at which
                            ShopWeb should warn you that a product
                            needs attention.
                        </p>

                        <p>
                            For example, if the minimum stock level
                            is 10 units, a product with 10 or fewer
                            units will appear as low stock.
                        </p>
                    `
                },

                {
                    title: "What does product archiving mean?",
                    content: `
                        <p>
                            Archiving makes a product inactive
                            without permanently removing its
                            historical records.
                        </p>

                        <p>
                            This is useful when you stop selling
                            a product but want to preserve its
                            previous transaction history.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Inventory Management",
            icon: "🏬",
            questions: [

                {
                    title: "How do I restock a product?",
                    content: `
                        <ol>
                            <li>Open Inventory.</li>
                            <li>Select the product.</li>
                            <li>Enter the quantity purchased.</li>
                            <li>Enter the actual purchase unit cost.</li>
                            <li>Enter supplier or purchase details if available.</li>
                            <li>Submit the restocking transaction.</li>
                        </ol>

                        <p>
                            ShopWeb increases the available stock
                            and records a stock movement.
                        </p>
                    `
                },

                {
                    title: "What is weighted average cost?",
                    content: `
                        <p>
                            Weighted average cost calculates the
                            average purchase cost of available stock
                            after a new purchase.
                        </p>

                        <p><strong>Example:</strong></p>

                        <ul>
                            <li>Existing stock: 10 units at KSh 100 each.</li>
                            <li>New purchase: 10 units at KSh 120 each.</li>
                        </ul>

                        <p>
                            Total inventory cost:
                            KSh 1,000 + KSh 1,200 = KSh 2,200.
                        </p>

                        <p>
                            Total units: 20.
                        </p>

                        <p>
                            New average unit cost:
                            KSh 2,200 ÷ 20 = KSh 110.
                        </p>
                    `
                },

                {
                    title: "What is a stock movement?",
                    content: `
                        <p>
                            A stock movement is a record of a change
                            in product quantity.
                        </p>

                        <p>Examples include:</p>

                        <ul>
                            <li>Opening stock.</li>
                            <li>Purchases and restocking.</li>
                            <li>Sales.</li>
                            <li>Customer returns.</li>
                            <li>Stock adjustments.</li>
                        </ul>

                        <p>
                            Reviewing movements helps you understand
                            why stock quantities have changed.
                        </p>
                    `
                },

                {
                    title: "What should I do if physical stock differs from ShopWeb?",
                    content: `
                        <ol>
                            <li>Physically count the product.</li>
                            <li>Open Business Control Centre.</li>
                            <li>Go to Stock Adjustment / Stocktake.</li>
                            <li>Select the product.</li>
                            <li>Enter the physical quantity.</li>
                            <li>Choose the reason for the difference.</li>
                            <li>Add a note if necessary.</li>
                            <li>Apply the adjustment.</li>
                        </ol>

                        <p>
                            ShopWeb records the adjustment and updates
                            the product quantity.
                        </p>
                    `
                },

                {
                    title: "How are damaged or expired goods handled?",
                    content: `
                        <p>
                            Use the stock adjustment tool and select
                            the appropriate reason:
                        </p>

                        <ul>
                            <li>Damaged goods.</li>
                            <li>Expired goods.</li>
                            <li>Missing or stolen stock.</li>
                            <li>Found stock.</li>
                        </ul>

                        <p>
                            Always include a note explaining what
                            happened where possible.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Customer Management",
            icon: "👥",
            questions: [

                {
                    title: "Why should I register customers?",
                    content: `
                        <p>
                            Customer records help you identify
                            customers and associate sales with
                            their records.
                        </p>

                        <p>
                            You can record names, phone numbers
                            and email addresses.
                        </p>

                        <p>
                            Customer records can also help you
                            understand purchasing activity.
                        </p>
                    `
                },

                {
                    title: "How do I add a customer?",
                    content: `
                        <ol>
                            <li>Open the Customers section.</li>
                            <li>Enter the customer's name.</li>
                            <li>Enter their phone number if available.</li>
                            <li>Enter their email if available.</li>
                            <li>Save the customer.</li>
                        </ol>

                        <p>
                            Customers can then be selected during
                            applicable POS transactions.
                        </p>
                    `
                },

                {
                    title: "Can I use POS without registering a customer?",
                    content: `
                        <p>
                            Yes. ShopWeb supports walk-in sales
                            where a customer record is not selected.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Employee Management",
            icon: "👨‍💼",
            questions: [

                {
                    title: "How do I register an employee?",
                    content: `
                        <ol>
                            <li>Open Employees.</li>
                            <li>Enter the employee's name.</li>
                            <li>Select their role.</li>
                            <li>Enter their phone number.</li>
                            <li>Enter their starting date.</li>
                            <li>Save the record.</li>
                        </ol>
                    `
                },

                {
                    title: "Does employee registration create login accounts?",
                    content: `
                        <p>
                            No. The current employee module stores
                            employee information.
                        </p>

                        <p>
                            It does not yet provide individual login
                            accounts, passwords or role-based access
                            permissions.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Expenses",
            icon: "💸",
            questions: [

                {
                    title: "How do I record an expense?",
                    content: `
                        <ol>
                            <li>Open Expenses.</li>
                            <li>Enter the expense date.</li>
                            <li>Select the expense category.</li>
                            <li>Enter the amount.</li>
                            <li>Add a description.</li>
                            <li>Save the expense.</li>
                        </ol>

                        <p>
                            Examples include rent, electricity,
                            transport, wages and other operating costs.
                        </p>
                    `
                },

                {
                    title: "Do purchases reduce net profit immediately?",
                    content: `
                        <p>
                            No. Inventory purchases are not treated
                            as ordinary operating expenses.
                        </p>

                        <p>
                            The cost of inventory becomes Cost of
                            Goods Sold when the products are sold.
                        </p>

                        <p>
                            Operating expenses such as rent and
                            electricity are deducted when calculating
                            net profit.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Financial Reports",
            icon: "📊",
            questions: [

                {
                    title: "What does the Reports section show?",
                    content: `
                        <p>
                            Reports summarize recorded business
                            activity within a selected date range.
                        </p>

                        <ul>
                            <li>Total revenue.</li>
                            <li>Cost of Goods Sold.</li>
                            <li>Gross profit.</li>
                            <li>Operating expenses.</li>
                            <li>Net profit or loss.</li>
                            <li>Net profit margin.</li>
                        </ul>

                        <p>
                            You can also review recorded sales
                            and export report information.
                        </p>
                    `
                },

                {
                    title: "What is revenue?",
                    content: `
                        <p>
                            Revenue is the value of goods sold
                            before deducting the cost of those goods
                            and operating expenses.
                        </p>
                    `
                },

                {
                    title: "What is gross profit?",
                    content: `
                        <p>
                            Gross Profit = Revenue − Cost of Goods Sold.
                        </p>

                        <p>
                            It measures the profit made from selling
                            products before operating expenses.
                        </p>
                    `
                },

                {
                    title: "What is net profit?",
                    content: `
                        <p>
                            Net Profit = Gross Profit − Operating Expenses.
                        </p>

                        <p>
                            It represents the recorded business
                            profit after the operating expenses
                            included in the report.
                        </p>
                    `
                },

                {
                    title: "What is profit margin?",
                    content: `
                        <p>
                            Net Profit Margin =
                            (Net Profit ÷ Revenue) × 100.
                        </p>

                        <p>
                            For example, if revenue is KSh 10,000
                            and net profit is KSh 2,000:
                        </p>

                        <p>
                            Net profit margin = 20%.
                        </p>
                    `
                },

                {
                    title: "Can I export reports?",
                    content: `
                        <p>
                            Yes. Use the CSV export option in
                            Reports to export the report data
                            for further analysis in spreadsheet
                            applications.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Business Control Centre",
            icon: "🎯",
            questions: [

                {
                    title: "What is the Business Control Centre?",
                    content: `
                        <p>
                            The Business Control Centre provides
                            additional tools for monitoring the
                            financial and operational health of
                            your shop.
                        </p>

                        <p>Its current tools include:</p>

                        <ul>
                            <li>Outstanding customer balances.</li>
                            <li>Customer payment collection.</li>
                            <li>Stock adjustments.</li>
                            <li>Sale returns and refunds.</li>
                            <li>Daily cash reconciliation.</li>
                            <li>Audit history.</li>
                            <li>Extended backup restoration.</li>
                        </ul>
                    `
                },

                {
                    title: "How do I collect a credit payment?",
                    content: `
                        <ol>
                            <li>Open Business Control Centre.</li>
                            <li>Find Collect a Customer Payment.</li>
                            <li>Select the outstanding sale.</li>
                            <li>Enter the amount received.</li>
                            <li>Select the payment method.</li>
                            <li>Select the payment date.</li>
                            <li>Record the payment.</li>
                        </ol>

                        <p>
                            The customer's outstanding balance
                            is reduced by the amount recorded.
                        </p>

                        <p>
                            Do not record a payment until it has
                            actually been received.
                        </p>
                    `
                },

                {
                    title: "What is an outstanding balance?",
                    content: `
                        <p>
                            An outstanding balance is the amount
                            a customer still owes the business.
                        </p>

                        <p>
                            Outstanding Balance =
                            Sale Amount − Recorded Payments.
                        </p>
                    `
                },

                {
                    title: "How do I record a product return?",
                    content: `
                        <ol>
                            <li>Open Business Control Centre.</li>
                            <li>Go to Sale Return / Refund.</li>
                            <li>Select the original sale.</li>
                            <li>Select the product being returned.</li>
                            <li>Enter the quantity.</li>
                            <li>Enter the reason.</li>
                            <li>Select the refund method.</li>
                            <li>Record the return.</li>
                        </ol>

                        <p>
                            The current return workflow restores
                            the returned quantity to stock and
                            records the refund separately.
                        </p>

                        <p>
                            Verify the original sale and the
                            actual refund before submitting.
                        </p>
                    `
                },

                {
                    title: "How does cash reconciliation work?",
                    content: `
                        <p>
                            Cash reconciliation compares recorded
                            cash transactions with the physical
                            cash counted.
                        </p>

                        <p>
                            Expected Cash =
                            Recorded Cash Sales +
                            Recorded Cash Credit Repayments −
                            Recorded Cash Refunds.
                        </p>

                        <p>
                            Difference = Physical Cash Counted −
                            Expected Cash.
                        </p>

                        <p>
                            A negative difference indicates a
                            shortage. A positive difference
                            indicates a surplus.
                        </p>

                        <p>
                            The current tool does not automatically
                            import M-Pesa or bank statements and
                            does not yet account for opening cash
                            balances or all cash expenses.
                        </p>
                    `
                },

                {
                    title: "What is the audit trail?",
                    content: `
                        <p>
                            The audit trail records selected
                            important actions performed through
                            the Business Control Centre.
                        </p>

                        <p>
                            Examples include payments, stock
                            adjustments, returns and reconciliations.
                        </p>

                        <p>
                            It helps the business owner understand
                            what changes were recorded.
                        </p>

                        <p>
                            It is not yet a complete system-wide
                            security or activity log.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Settings and Data Safety",
            icon: "⚙️",
            questions: [

                {
                    title: "What can I change in Settings?",
                    content: `
                        <p>
                            Settings allows you to configure
                            business information such as:
                        </p>

                        <ul>
                            <li>Shop name.</li>
                            <li>Phone number.</li>
                            <li>Business location.</li>
                            <li>Currency.</li>
                        </ul>

                        <p>
                            Keep your business information
                            accurate so it appears correctly
                            throughout the application.
                        </p>
                    `
                },

                {
                    title: "Where is my ShopWeb data stored?",
                    content: `
                        <p>
                            The current frontend prototype stores
                            business information in your browser's
                            localStorage.
                        </p>

                        <p>
                            This means your records are stored
                            locally in the browser on the device
                            where you use ShopWeb.
                        </p>

                        <p>
                            Clearing browser data, changing
                            browsers or using another device
                            may make the records unavailable.
                        </p>

                        <p>
                            The current prototype does not
                            automatically synchronize records
                            to an online server.
                        </p>
                    `
                },

                {
                    title: "How do I back up my business data?",
                    content: `
                        <ol>
                            <li>Open Settings or the applicable backup section.</li>
                            <li>Use the backup option.</li>
                            <li>Save the downloaded JSON file.</li>
                            <li>Keep a copy somewhere safe.</li>
                        </ol>

                        <p>
                            If using the extended Business Control
                            Centre backup, the file also includes
                            payment, refund, reconciliation and
                            audit records.
                        </p>

                        <p>
                            Make backups regularly.
                        </p>
                    `
                },

                {
                    title: "How do I restore a backup?",
                    content: `
                        <ol>
                            <li>Open Business Control Centre.</li>
                            <li>Find Data Restore.</li>
                            <li>Select the JSON backup file.</li>
                            <li>Confirm that you want to restore it.</li>
                            <li>Wait for ShopWeb to reload.</li>
                        </ol>

                        <p>
                            Restoring replaces the current records
                            with the records contained in the backup.
                        </p>

                        <p>
                            Always export a fresh backup before
                            restoring another file.
                        </p>
                    `
                }

            ]
        },

        {
            category: "Troubleshooting",
            icon: "🛠️",
            questions: [

                {
                    title: "Why is my product not appearing in POS?",
                    content: `
                        <ul>
                            <li>Check whether the product is active.</li>
                            <li>Check whether it exists in Products.</li>
                            <li>Check its available stock.</li>
                            <li>Refresh the POS page.</li>
                        </ul>
                    `
                },

                {
                    title: "Why is my stock quantity incorrect?",
                    content: `
                        <p>
                            Possible causes include:
                        </p>

                        <ul>
                            <li>Incorrect opening stock.</li>
                            <li>Unrecorded purchases.</li>
                            <li>Incorrect sales entries.</li>
                            <li>Damaged or missing goods.</li>
                            <li>Unrecorded customer returns.</li>
                        </ul>

                        <p>
                            Physically count the product and
                            investigate its stock movement history
                            before applying an adjustment.
                        </p>
                    `
                },

                {
                    title: "Why does my profit look different from my cash?",
                    content: `
                        <p>
                            Profit and cash received are different
                            business measurements.
                        </p>

                        <p>
                            A credit sale can generate recorded
                            revenue and gross profit even though
                            the customer has not paid yet.
                        </p>

                        <p>
                            Expenses, unpaid balances, stock
                            purchases and other cash movements
                            can also affect available cash.
                        </p>
                    `
                },

                {
                    title: "What should I do if ShopWeb stops responding?",
                    content: `
                        <ol>
                            <li>Do not immediately clear browser data.</li>
                            <li>Refresh the page.</li>
                            <li>Check the browser console for JavaScript errors.</li>
                            <li>Check whether your latest changes were saved.</li>
                            <li>Restore from a backup only if necessary.</li>
                        </ol>

                        <p>
                            If you encounter a serious problem,
                            preserve your existing data before
                            attempting repairs.
                        </p>
                    `
                }

            ]
        }

    ];


    // ==========================================
    // CREATE HELP CENTRE PAGE
    // ==========================================

    function createHelpPage() {

        const app = document.querySelector("#appContent");

        if (!app) {
            console.error("ShopWeb Help Centre: appContent not found.");
            return;
        }

        if (document.querySelector("#Help")) return;

        const page = document.createElement("section");

        page.id = HELP_ID;
        page.className = "page";

        page.innerHTML = `

            <div class="help-header">

                <div>
                    <span class="help-eyebrow">
                        SHOPWEB SUPPORT
                    </span>

                    <h1>Help Centre</h1>

                    <p>
                        Everything you need to understand
                        and operate ShopWeb.
                    </p>
                </div>

                <div class="help-header-icon">
                    ?
                </div>

            </div>


            <div class="help-search-box">

                <span>🔎</span>

                <input
                    type="search"
                    id="helpSearch"
                    placeholder="Search for a feature, question or topic..."
                    autocomplete="off"
                >

            </div>


            <div class="help-welcome">

                <h2>Welcome to ShopWeb Support 👋</h2>

                <p>
                    Find instructions, understand your business
                    reports and learn how to use every major
                    feature of ShopWeb.
                </p>

            </div>


            <div class="help-category-grid"
                 id="helpCategoryGrid">

            </div>


            <div class="help-results-heading">

                <div>
                    <h2 id="helpSectionTitle">
                        Browse Help Topics
                    </h2>

                    <p id="helpResultCount">
                        Select a category to get started.
                    </p>
                </div>

                <button
                    id="helpShowAll"
                    type="button"
                    class="help-clear-btn"
                >
                    Show all topics
                </button>

            </div>


            <div id="helpQuestions"
                 class="help-questions">

            </div>


            <div class="help-bottom-card">

                <div>
                    <h2>Still need help?</h2>

                    <p>
                        If something is not working as expected,
                        check the Troubleshooting section first.
                    </p>
                </div>

                <span>💡</span>

            </div>


            <div class="help-disclaimer">

                <strong>Important information</strong>

                <p>
                    ShopWeb is currently a frontend prototype.
                    Business records are stored locally in the
                    browser. Always keep regular backups.
                </p>

                <p>
                    Some advanced features and integrations,
                    including automated M-Pesa verification,
                    online synchronization, multi-user access
                    and bank statement imports, are not yet
                    available.
                </p>

            </div>

        `;

        app.appendChild(page);

        addHelpStyles();

        renderHelpCategories();

        renderHelpQuestions();

        bindHelpEvents();

    }


    // ==========================================
    // HELP CENTRE STYLES
    // ==========================================

    function addHelpStyles() {

        if (document.querySelector("#shopWebHelpStyles")) return;

        const style = document.createElement("style");

        style.id = "shopWebHelpStyles";

        style.textContent = `

            #Help {
                padding-bottom: 40px;
            }

            .help-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 20px;
                padding: 28px;
                background: #0f172a;
                color: white;
                border-radius: 16px;
                margin-bottom: 22px;
            }

            .help-header h1 {
                font-size: 30px;
                margin: 8px 0;
            }

            .help-header p {
                color: #cbd5e1;
                margin: 0;
            }

            .help-eyebrow {
                font-size: 11px;
                font-weight: 800;
                letter-spacing: 2px;
                color: #93c5fd;
            }

            .help-header-icon {
                width: 65px;
                height: 65px;
                display: grid;
                place-items: center;
                border-radius: 50%;
                background: #2563eb;
                color: white;
                font-size: 36px;
                font-weight: 800;
                flex-shrink: 0;
            }

            .help-search-box {
                display: flex;
                align-items: center;
                gap: 12px;
                background: white;
                padding: 15px 18px;
                border: 1px solid #cbd5e1;
                border-radius: 12px;
                margin-bottom: 22px;
            }

            .help-search-box input {
                border: none;
                outline: none;
                width: 100%;
                font-size: 15px;
                background: transparent;
            }

            .help-welcome {
                padding: 22px;
                background: #eff6ff;
                border-radius: 12px;
                margin-bottom: 24px;
            }

            .help-welcome h2 {
                margin-top: 0;
                color: #1e3a8a;
            }

            .help-welcome p {
                margin-bottom: 0;
                color: #334155;
                line-height: 1.7;
            }

            .help-category-grid {
                display: grid;
                grid-template-columns:
                    repeat(auto-fit, minmax(190px, 1fr));
                gap: 14px;
                margin-bottom: 30px;
            }

            .help-category-card {
                background: white;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                padding: 18px;
                cursor: pointer;
                text-align: left;
                transition: 0.2s;
            }

            .help-category-card:hover {
                border-color: #2563eb;
                transform: translateY(-2px);
            }

            .help-category-card.selected {
                border: 2px solid #2563eb;
                background: #eff6ff;
            }

            .help-category-icon {
                font-size: 25px;
                display: block;
                margin-bottom: 10px;
            }

            .help-category-card strong {
                display: block;
                color: #0f172a;
                margin-bottom: 5px;
            }

            .help-category-card small {
                color: #64748b;
            }

            .help-results-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 15px;
                margin-bottom: 15px;
            }

            .help-results-heading h2 {
                margin-bottom: 5px;
            }

            .help-results-heading p {
                color: #64748b;
                margin: 0;
            }

            .help-clear-btn {
                background: #eff6ff;
                border: 1px solid #bfdbfe;
                color: #1d4ed8;
                padding: 9px 13px;
                border-radius: 8px;
            }

            .help-question {
                background: white;
                border: 1px solid #e2e8f0;
                border-radius: 10px;
                margin-bottom: 12px;
                overflow: hidden;
            }

            .help-question summary {
                padding: 17px;
                cursor: pointer;
                font-weight: 700;
                color: #0f172a;
            }

            .help-question summary:hover {
                background: #f8fafc;
            }

            .help-answer {
                padding: 0 18px 18px;
                color: #475569;
                line-height: 1.75;
            }

            .help-answer ul,
            .help-answer ol {
                padding-left: 23px;
            }

            .help-answer li {
                margin-bottom: 7px;
            }

            .help-answer strong {
                color: #0f172a;
            }

            .help-bottom-card {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 23px;
                background: #f1f5f9;
                border-radius: 12px;
                margin-top: 28px;
            }

            .help-bottom-card h2 {
                margin-top: 0;
            }

            .help-bottom-card p {
                color: #64748b;
                margin-bottom: 0;
            }

            .help-bottom-card span {
                font-size: 35px;
            }

            .help-disclaimer {
                margin-top: 20px;
                padding: 18px;
                background: #fff7ed;
                border-left: 4px solid #f97316;
                border-radius: 8px;
                color: #7c2d12;
                line-height: 1.6;
            }

            .help-disclaimer p:last-child {
                margin-bottom: 0;
            }

            .help-empty {
                background: white;
                border: 1px dashed #cbd5e1;
                padding: 30px;
                text-align: center;
                border-radius: 12px;
                color: #64748b;
            }

            @media(max-width:600px) {

                .help-header {
                    padding: 20px;
                }

                .help-header h1 {
                    font-size: 24px;
                }

                .help-header-icon {
                    width: 48px;
                    height: 48px;
                    font-size: 27px;
                }

                .help-results-heading {
                    align-items: flex-start;
                    flex-direction: column;
                }

                .help-bottom-card {
                    align-items: flex-start;
                }

            }

        `;

        document.head.appendChild(style);

    }


    // ==========================================
    // CATEGORY RENDERING
    // ==========================================

    let selectedCategory = null;

    function renderHelpCategories() {

        const grid = document.querySelector(
            "#helpCategoryGrid"
        );

        if (!grid) return;

        grid.innerHTML = helpTopics.map((topic, index) => `

            <button
                type="button"
                class="help-category-card ${
                    selectedCategory === index ? "selected" : ""
                }"
                data-help-category="${index}"
            >

                <span class="help-category-icon">
                    ${topic.icon}
                </span>

                <strong>${topic.category}</strong>

                <small>
                    ${topic.questions.length} help topics
                </small>

            </button>

        `).join("");

    }


    // ==========================================
    // QUESTION RENDERING
    // ==========================================

    function renderHelpQuestions(query = "") {

        const container = document.querySelector(
            "#helpQuestions"
        );

        if (!container) return;

        const search = query.trim().toLowerCase();

        let results = [];

        helpTopics.forEach((topic, index) => {

            if (
                selectedCategory !== null &&
                selectedCategory !== index &&
                !search
            ) return;

            topic.questions.forEach(question => {

                const searchable = (
                    topic.category + " " +
                    question.title + " " +
                    question.content.replace(/<[^>]*>/g, " ")
                ).toLowerCase();

                if (
                    !search ||
                    searchable.includes(search)
                ) {

                    results.push({
                        ...question,
                        category: topic.category
                    });

                }

            });

        });


        const title = document.querySelector(
            "#helpSectionTitle"
        );

        const count = document.querySelector(
            "#helpResultCount"
        );


        title.textContent = search
            ? "Search Results"
            : selectedCategory === null
                ? "All Help Topics"
                : helpTopics[selectedCategory].category;


        count.textContent =
            `${results.length} topic(s) found`;


        if (!results.length) {

            container.innerHTML = `

                <div class="help-empty">

                    <h3>No matching topics found.</h3>

                    <p>
                        Try another search term or browse
                        a different category.
                    </p>

                </div>

            `;

            return;

        }


        container.innerHTML = results.map((question, index) => `

            <details class="help-question">

                <summary>
                    ${question.title}
                </summary>

                <div class="help-answer">

                    ${question.content}

                    <p>
                        <small>
                            Category: ${question.category}
                        </small>
                    </p>

                </div>

            </details>

        `).join("");

    }


    // ==========================================
    // HELP EVENTS
    // ==========================================

    function bindHelpEvents() {

        const search = document.querySelector(
            "#helpSearch"
        );

        search.addEventListener("input", () => {

            selectedCategory = null;

            renderHelpCategories();

            renderHelpQuestions(search.value);

        });


        document.querySelector(
            "#helpCategoryGrid"
        ).addEventListener("click", event => {

            const button = event.target.closest(
                "[data-help-category]"
            );

            if (!button) return;

            selectedCategory = Number(
                button.dataset.helpCategory
            );

            search.value = "";

            renderHelpCategories();

            renderHelpQuestions();

        });


        document.querySelector(
            "#helpShowAll"
        ).addEventListener("click", () => {

            selectedCategory = null;

            search.value = "";

            renderHelpCategories();

            renderHelpQuestions();

        });

    }


    // ==========================================
    // CONNECT HELP TO SIDEBAR
    // ==========================================

    function connectHelpNavigation() {

        const nav = document.querySelector(
            "#sideBar nav"
        );

        if (!nav) return;

        let link = nav.querySelector(
            'a[href="#Help"]'
        );

        if (!link) {

            link = document.createElement("a");

            link.href = "#Help";

            nav.appendChild(link);

        }

        link.textContent = "Help Centre";

        link.addEventListener("click", event => {

            event.preventDefault();

            document.querySelectorAll(".page").forEach(page => {

                page.classList.toggle(
                    "active",
                    page.id === HELP_ID
                );

            });

            nav.querySelectorAll("a").forEach(item => {

                item.classList.toggle(
                    "active-link",
                    item === link
                );

            });

            history.replaceState(
                null,
                "",
                "#Help"
            );

            if (window.innerWidth < 750) {

                document.querySelector(
                    "#sideBar"
                )?.classList.add("hidden");

            }

        });

    }


    // ==========================================
    // INITIALIZE HELP CENTRE
    // ==========================================

    function initializeHelpCentre() {

        createHelpPage();

        connectHelpNavigation();

        if (location.hash === "#Help") {

            document.querySelectorAll(".page").forEach(page => {

                page.classList.toggle(
                    "active",
                    page.id === HELP_ID
                );

            });

        }

    }


    initializeHelpCentre();

})();
