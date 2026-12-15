"use strict";

// ShopWeb Assistant - floating chat bubble. Load AFTER cloud.js and index.js, BEFORE auth.js.
// Answers come from /api/assistant/ask, which computes them from the signed-in shop's own records.
// Chat history lives in memory only (never in browser storage) and is wiped on logout.
(function () {
    const cloud = window.ShopWebCloud;
    const MAX_LENGTH = 400;
    let root = null, panel, log, form, input, sendButton, chips, launcher;
    let context = {};
    let busy = false;
    let enabled = false;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function build() {
        root = el("div", "sw-assistant");
        root.hidden = true;

        launcher = el("button", "sw-launcher");
        launcher.type = "button";
        launcher.setAttribute("aria-label", "Open ShopWeb assistant");
        launcher.setAttribute("aria-expanded", "false");
        launcher.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm3 5v2h10V8H7zm0 4v2h7v-2H7z"/></svg>';

        panel = el("section", "sw-panel");
        panel.hidden = true;
        panel.setAttribute("role", "dialog");
        panel.setAttribute("aria-label", "ShopWeb assistant");

        const header = el("header", "sw-header");
        const title = el("div", "sw-title");
        title.append(el("strong", "", "ShopWeb Assistant"), el("small", "", "Answers from your own shop records"));
        const clear = el("button", "sw-icon-btn", "Clear");
        clear.type = "button";
        clear.setAttribute("aria-label", "Clear conversation");
        const close = el("button", "sw-icon-btn", "✕");
        close.type = "button";
        close.setAttribute("aria-label", "Close assistant");
        header.append(title, clear, close);

        log = el("div", "sw-log");
        log.setAttribute("aria-live", "polite");
        chips = el("div", "sw-chips");

        form = el("form", "sw-form");
        input = el("input", "sw-input");
        input.type = "text";
        input.maxLength = MAX_LENGTH;
        input.placeholder = "Ask about profit, stock, customers…";
        input.autocomplete = "off";
        input.setAttribute("aria-label", "Your question");
        sendButton = el("button", "sw-send", "Send");
        sendButton.type = "submit";
        form.append(input, sendButton);

        panel.append(header, log, chips, form);
        root.append(panel, launcher);
        document.body.append(root);

        launcher.addEventListener("click", () => toggle());
        close.addEventListener("click", () => toggle(false));
        clear.addEventListener("click", () => { resetConversation(); greet(); });
        form.addEventListener("submit", event => { event.preventDefault(); ask(input.value); });
        panel.addEventListener("keydown", event => { if (event.key === "Escape") toggle(false); });
    }

    function toggle(open) {
        const show = open === undefined ? panel.hidden : open;
        panel.hidden = !show;
        launcher.setAttribute("aria-expanded", String(show));
        launcher.classList.toggle("sw-open", show);
        if (show) {
            if (!log.childElementCount) greet();
            setTimeout(() => input.focus(), 50);
        }
    }

    // ---- rendering (textContent only: assistant text is never inserted as HTML) ----

    function scroll() { log.scrollTop = log.scrollHeight; }

    function addUser(text) {
        const bubble = el("div", "sw-msg sw-user");
        bubble.append(el("p", "", text));
        log.append(bubble);
        scroll();
    }

    function addBot(data) {
        const bubble = el("div", "sw-msg sw-bot");
        const lines = String(data.answer || "").split("\n");
        let list = null;
        lines.forEach(line => {
            if (/^\s*-\s+/.test(line)) {
                if (!list) { list = el("ul"); bubble.append(list); }
                list.append(el("li", "", line.replace(/^\s*-\s+/, "")));
            } else {
                list = null;
                if (line.trim()) bubble.append(el("p", "", line));
            }
        });
        if (data.table && data.table.rows && data.table.rows.length) {
            const wrap = el("div", "sw-table");
            const table = el("table");
            const head = el("tr");
            data.table.columns.forEach(column => head.append(el("th", "", column)));
            const thead = el("thead");
            thead.append(head);
            const body = el("tbody");
            data.table.rows.forEach(row => {
                const tr = el("tr");
                row.forEach(cell => tr.append(el("td", "", cell)));
                body.append(tr);
            });
            table.append(thead, body);
            wrap.append(table);
            bubble.append(wrap);
        }
        log.append(bubble);
        showChips(data.suggestions || []);
        scroll();
    }

    function showChips(suggestions) {
        chips.innerHTML = "";
        suggestions.slice(0, 4).forEach(text => {
            const chip = el("button", "sw-chip", text);
            chip.type = "button";
            chip.addEventListener("click", () => ask(text));
            chips.append(chip);
        });
    }

    function typing(on) {
        const existing = log.querySelector(".sw-typing");
        if (existing) existing.remove();
        if (on) {
            const bubble = el("div", "sw-msg sw-bot sw-typing", "Thinking…");
            log.append(bubble);
            scroll();
        }
    }

    // ---- conversation ----

    function greet() {
        const session = window.ShopWebAuth && window.ShopWebAuth.current();
        const name = window.ShopWebApp && window.ShopWebApp.displayName ? window.ShopWebApp.displayName() : "";
        const sub = (session && session.subscription) || {};
        const demoNote = sub.demo ? " You're exploring a demo shop, so I'm using sample data - ask me anything to see what I can do."
            : sub.explore ? " Your subscription has expired, so I can show your records but not change them." : "";
        addBot({
            answer: `Hello${name ? " " + name : ""}! I'm your shop assistant. I read your sales, stock, expenses and customers and answer in plain language. I never guess numbers - if something isn't recorded, I'll say so.${demoNote}`,
            suggestions: ["How is my business doing?", "Which products are most profitable?", "What should I restock?", "Who owes me money?"]
        });
    }

    async function ask(text) {
        const question = String(text || "").trim().slice(0, MAX_LENGTH);
        if (!question || busy || !enabled) return;
        busy = true;
        input.value = "";
        sendButton.disabled = true;
        chips.innerHTML = "";
        addUser(question);
        typing(true);
        try {
            const data = await cloud.ask(question, context);
            typing(false);
            context = data.context || {};
            addBot(data);
        } catch (error) {
            typing(false);
            console.error("ShopWeb assistant request failed:", error);
            if (error.status === 401) return;
            addBot({ answer: explain(error), suggestions: [] });
        } finally {
            busy = false;
            sendButton.disabled = false;
            if (!panel.hidden) input.focus();
        }
    }

    // Say what actually went wrong, so a failure can be fixed instead of guessed at.
    function explain(error) {
        if (error.status === 429) return "You're asking very quickly - please wait a moment and try again.";
        if (error.network) return "I can't reach the ShopWeb server right now. Check your internet connection (the server may also be waking up - try again in a minute).";
        if (error.status === 402) return "The assistant is only available to accounts that can read their shop data. Subscribe or renew to continue.";
        if (error.status === 404) return "The assistant is not installed on the server yet. The backend (app.py) needs to be updated and redeployed.";
        if (error.status === 403) return "The server refused this request (403). Sign out and sign in again.";
        if (error.status >= 500) return `The server hit an error while answering (HTTP ${error.status}). Open Render > Logs and look for "Unhandled API error" to see why.`;
        return error.message || "I couldn't answer that right now.";
    }

    function resetConversation() {
        context = {};
        if (log) log.innerHTML = "";
        if (chips) chips.innerHTML = "";
        if (input) input.value = "";
    }

    window.ShopWebAssistant = Object.freeze({
        enable() {
            if (!root) build();
            enabled = true;
            root.hidden = false;
        },
        reset() {
            enabled = false;
            resetConversation();
            if (root) { root.hidden = true; panel.hidden = true; launcher.setAttribute("aria-expanded", "false"); }
        }
    });
})();
