"use strict";

// Financial Knowledge page. Load AFTER index.js (uses its helpers: ensurePage, safe, money, setText, state).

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
            <p>Calculated from your ShopWeb cloud records. Not a substitute for full accounts.</p>
            <div class="finance-record-summary">
                <div><small>Recorded revenue</small><strong id="fkRevenue">—</strong></div>
                <div><small>Gross profit</small><strong id="fkGross">—</strong></div>
                <div><small>Expenses</small><strong id="fkExpenses">—</strong></div>
                <div><small>Net result</small><strong id="fkNet">—</strong></div>
            </div>
        </div>
        <p class="muted section-gap">Educational information only. ShopWeb is not a full accounting, tax, audit or cash-reconciliation system.</p>`;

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
    const month = state.dashboard ? state.dashboard.month : null;
    setText("#fkRevenue", month ? money(month.revenue) : "—");
    setText("#fkGross", month ? money(month.grossProfit) : "—");
    setText("#fkExpenses", month ? money(month.expenses) : "—");
    setText("#fkNet", month ? money(month.netProfit) : "—");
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
