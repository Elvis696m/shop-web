"use strict";

// ShopWeb authentication, subscription gate and logout. Load AFTER cloud.js, index.js and assistant.js.
(function () {
    const cloud = window.ShopWebCloud;
    const $ = selector => document.querySelector(selector);

    const screens = { auth: $("#authScreen"), subscription: $("#subscriptionScreen") };
    const forms = { login: $("#loginForm"), register: $("#registerForm"), forgot: $("#forgotForm"), reset: $("#resetForm") };
    const banner = $("#serverBanner");
    // Optional page elements: if one is missing from index.html, skip it instead of crashing the whole script
    // (a crash here used to stop the logout button and the "stay signed in" check from ever being set up).
    const on = (selector, event, handler) => { const element = $(selector); if (element) element.addEventListener(event, handler); };

    let session = null;
    let pollTimer = null;
    let leaving = false;
    const MIN_PASSWORD = 10;

    // ---------------------------------------------------------------- helpers
    function say(selector, text, ok = false) {
        const element = $(selector);
        if (!element) return;
        element.textContent = text || "";
        element.style.color = ok ? "#16a34a" : "#dc2626";
    }

    function showBanner(text) {
        if (!banner) return;
        banner.textContent = text || "";
        banner.hidden = !text;
    }

    function busy(form, isBusy, label) {
        form.querySelectorAll("button[type=submit], .busy-target").forEach(button => {
            if (isBusy) { button.dataset.label = button.textContent; button.textContent = label || "Please wait…"; }
            else if (button.dataset.label) { button.textContent = button.dataset.label; }
            button.disabled = isBusy;
        });
    }

    function showScreen(name) {            // "auth" | "subscription" | "app"
        screens.auth.hidden = name !== "auth";
        screens.subscription.hidden = name !== "subscription";
        document.body.classList.toggle("auth-locked", name !== "app");
        if (name !== "auth") showBanner("");
    }

    function showForm(name) {
        Object.entries(forms).forEach(([key, form]) => { form.hidden = key !== name; });
        ["#loginMessage", "#registerMessage", "#forgotMessage", "#resetMessage"].forEach(selector => say(selector, ""));
    }

    function clearSecrets() {
        document.querySelectorAll('input[type="password"]').forEach(input => { input.value = ""; });
        const code = $("#resetCode");
        if (code) code.value = "";
    }

    // ---------------------------------------------------------------- entering and leaving the app
    // Everyone who signs in gets into the app. With an active subscription it is their shop; without one it is
    // EXPLORE MODE (read-only: a sample shop for new accounts, their own records for expired ones).
    function enterApp(payload) {
        session = payload;
        window.ShopWebApp.reset();
        if (window.ShopWebAssistant) window.ShopWebAssistant.reset();
        showScreen("app");
        window.ShopWebApp.start(payload);
        if (window.ShopWebAssistant) window.ShopWebAssistant.enable(payload);
    }

    async function refreshSession() {
        const me = await cloud.me();
        enterApp(me);
    }

    function localLogout(message) {
        if (leaving) return;
        leaving = true;
        try {
            clearTimeout(pollTimer);
            cloud.setToken(null);                      // the token goes first: even if something below fails, the user is out
            session = null;
            try { if (window.ShopWebApp) window.ShopWebApp.reset(); } catch (error) { console.error("App reset failed:", error); }
            try { if (window.ShopWebAssistant) window.ShopWebAssistant.reset(); } catch (error) { console.error("Assistant reset failed:", error); }
            clearSecrets();
            showForm("login");
            showScreen("auth");
            if (message) say("#loginMessage", message, true);
        } finally {
            leaving = false;                           // can never stay stuck, so the button always works again
        }
    }

    function logout(message) {
        // Tell the server to revoke the token (fire and forget: never keep the user waiting), then wipe local state.
        if (cloud.getToken()) cloud.logout().catch(() => {});
        localLogout(message || "You have been signed out.");
    }

    window.ShopWebAuth = Object.freeze({ logout, current: () => session, showSubscription: () => session && showSubscription(session) });

    // ---------------------------------------------------------------- form switching
    $("#showRegister").addEventListener("click", () => showForm("register"));
    $("#showLogin").addEventListener("click", () => showForm("login"));
    $("#showForgot").addEventListener("click", () => {
        showForm("forgot");
        $("#forgotEmail").value = $("#loginEmail").value;
    });
    document.querySelectorAll(".js-back-login").forEach(button => button.addEventListener("click", () => showForm("login")));

    // ---------------------------------------------------------------- register
    forms.register.addEventListener("submit", async event => {
        event.preventDefault();
        const password = $("#registerPassword").value;
        if (password.length < MIN_PASSWORD) return say("#registerMessage", `Use at least ${MIN_PASSWORD} characters.`);
        busy(forms.register, true, "Creating account…");
        say("#registerMessage", "Creating your account…", true);
        try {
            const data = await cloud.register({
                fullName: $("#registerName").value.trim(),
                email: $("#registerEmail").value.trim(),
                businessName: $("#registerBusiness").value.trim(),
                password
            });
            cloud.setToken(data.accessToken);
            clearSecrets();
            enterApp(data);
        } catch (error) {
            say("#registerMessage", error.message);
        } finally {
            busy(forms.register, false);
        }
    });

    // ---------------------------------------------------------------- login
    forms.login.addEventListener("submit", async event => {
        event.preventDefault();
        busy(forms.login, true, "Signing in…");
        say("#loginMessage", "Signing in…", true);
        try {
            const data = await cloud.login({ email: $("#loginEmail").value.trim(), password: $("#loginPassword").value });
            cloud.setToken(data.accessToken);
            clearSecrets();
            say("#loginMessage", "");
            enterApp(data);
        } catch (error) {
            say("#loginMessage", error.status === 429 ? "Too many attempts. Please wait a few minutes and try again." : error.message);
        } finally {
            busy(forms.login, false);
        }
    });

    // ---------------------------------------------------------------- forgot / reset password
    forms.forgot.addEventListener("submit", async event => {
        event.preventDefault();
        const email = $("#forgotEmail").value.trim();
        busy(forms.forgot, true, "Sending…");
        try {
            const data = await cloud.forgotPassword({ email });
            showForm("reset");
            $("#resetEmail").value = email;
            say("#resetMessage", data.message, true);
        } catch (error) {
            say("#forgotMessage", error.message);
        } finally {
            busy(forms.forgot, false);
        }
    });

    forms.reset.addEventListener("submit", async event => {
        event.preventDefault();
        const password = $("#resetPassword").value;
        if (password !== $("#resetPassword2").value) return say("#resetMessage", "The two passwords do not match.");
        if (password.length < MIN_PASSWORD) return say("#resetMessage", `Use at least ${MIN_PASSWORD} characters.`);
        busy(forms.reset, true, "Saving…");
        try {
            const data = await cloud.resetPassword({ email: $("#resetEmail").value.trim(), code: $("#resetCode").value.trim(), newPassword: password });
            clearSecrets();
            showForm("login");
            say("#loginMessage", data.message, true);
        } catch (error) {
            say("#resetMessage", error.message);
        } finally {
            busy(forms.reset, false);
        }
    });

    // ---------------------------------------------------------------- subscription screen
    function showSubscription(payload) {
        const sub = payload.subscription || {};
        showScreen("subscription");
        const label = sub.status === "expired" ? "Your ShopWeb subscription has expired."
            : sub.status === "free_ended" ? "The free period has ended. Subscribe to keep adding and editing your records."
            : "Activate your ShopWeb subscription.";
        $("#subStatus").textContent = label;
        $("#subPrice").textContent = `KSh ${Number(sub.amountKES || 300).toLocaleString("en-KE")} per month`;
        say("#subMessage", "");
        $("#subPayBtn").disabled = false;
        const back = $("#subBackBtn");
        if (back) back.hidden = false;
    }

    $("#subPayBtn").addEventListener("click", async () => {
        const button = $("#subPayBtn");
        const phone = $("#subPhone").value.trim();
        if (!phone) return say("#subMessage", "Enter the Safaricom number that will pay.");
        button.disabled = true;
        say("#subMessage", "Sending the M-Pesa request…", true);
        try {
            const data = await cloud.checkout({ phone });
            say("#subMessage", data.message, true);
            poll(data.paymentId, 0);
        } catch (error) {
            say("#subMessage", error.message);
            button.disabled = false;
        }
    });

    async function poll(paymentId, attempt) {
        clearTimeout(pollTimer);
        try {
            const result = await cloud.subscriptionPayment(paymentId);
            if (result.status === "success" || (result.subscription && result.subscription.active)) {
                say("#subMessage", "Payment received. Opening ShopWeb…", true);
                await refreshSession();
                return;
            }
            if (result.status === "failed") {
                say("#subMessage", result.message ? `Payment not completed: ${result.message}` : "Payment was not completed. You can try again.");
                $("#subPayBtn").disabled = false;
                return;
            }
        } catch (error) {
            if (error.status === 401) return;
        }
        if (attempt < 45) pollTimer = setTimeout(() => poll(paymentId, attempt + 1), 4000);
        else { say("#subMessage", "Still waiting for M-Pesa. If you approved the payment, press “I have paid”."); $("#subPayBtn").disabled = false; }
    }

    $("#subCheckBtn").addEventListener("click", async () => {
        say("#subMessage", "Checking…", true);
        try {
            const status = await cloud.subscription();
            if (status.active) return refreshSession();
            if (status.lastPayment && status.lastPayment.status === "pending") return poll(status.lastPayment.id, 0);
            say("#subMessage", "No payment received yet.");
        } catch (error) {
            say("#subMessage", error.message);
        }
    });

    $("#subLogoutBtn").addEventListener("click", () => logout());
    on("#subBackBtn", "click", () => { clearTimeout(pollTimer); showScreen("app"); });

    // ---------------------------------------------------------------- logout buttons and account settings
    // One listener on the document: works for every logout button, however the page was built or re-rendered.
    document.addEventListener("click", event => {
        if (event.target.closest("#logoutBtn, #settingsLogoutBtn, #logoutButton, [data-logout]")) {
            event.preventDefault();
            logout();
        }
    });

    const passwordForm = $("#passwordForm");
    if (passwordForm) {
        passwordForm.addEventListener("submit", async event => {
            event.preventDefault();
            const next = $("#newPassword").value;
            if (next !== $("#newPassword2").value) return say("#passwordMessage", "The new passwords do not match.");
            if (next.length < MIN_PASSWORD) return say("#passwordMessage", `Use at least ${MIN_PASSWORD} characters.`);
            busy(passwordForm, true, "Saving…");
            try {
                const data = await cloud.changePassword({ currentPassword: $("#currentPassword").value, newPassword: next });
                cloud.setToken(data.accessToken);      // this device stays signed in, all others are signed out
                passwordForm.reset();
                say("#passwordMessage", data.message, true);
            } catch (error) {
                say("#passwordMessage", error.message);
            } finally {
                busy(passwordForm, false);
            }
        });
    }

    // ---------------------------------------------------------------- global events
    window.addEventListener("shopweb:unauthorized", () => {
        if (cloud.getToken()) localLogout("Your session has ended. Please sign in again.");
    });
    window.addEventListener("shopweb:subscription-required", () => {
        // Only meaningful when a paid session runs out mid-use. In explore mode a refused write is expected and handled on the page.
        if (cloud.getToken() && session && session.subscription && session.subscription.active) refreshSession().catch(() => {});
    });
    window.addEventListener("shopweb:slow", event => {
        if (screens.auth.hidden && screens.subscription.hidden) return;   // app screens show their own banner
        showBanner(event.detail ? "Connecting to ShopWeb… the server may need up to a minute to wake up." : "");
    });

    // ---------------------------------------------------------------- start-up
    // A half-updated site (one file replaced, others old) is the most common reason for "nothing works".
    // Say exactly what is missing instead of failing silently.
    function missingPieces() {
        const missing = [];
        if (!window.ShopWebCloud) missing.push("cloud.js");
        if (!window.ShopWebApp) missing.push("index.js");
        if (!window.ShopWebAssistant) missing.push("assistant.js");
        return missing;
    }

    // "Free until 28 February 2027 · From 1 March: KSh 300/month" on the sign-in screen (the date comes from the server)
    async function showFreeNotice() {
        const notice = $("#freeNotice");
        if (!notice || !cloud || !cloud.publicConfig) return;
        try {
            const config = await cloud.publicConfig();
            if (!config.freeActive || !config.freeUntil) return;
            const format = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
            notice.textContent = `Free until ${format(config.freeUntil)} · From ${format(config.billingStarts)}: KSh ${Number(config.priceKES).toLocaleString("en-KE")} per month`;
            notice.hidden = false;
        } catch (error) { /* purely informational: never get in the way of signing in */ }
    }

    async function start() {
        showFreeNotice();
        const missing = missingPieces();
        if (missing.length) {
            console.error("ShopWeb: these files did not load before auth.js:", missing.join(", "));
            if (missing.some(name => name !== "assistant.js")) {
                showForm("login");
                showScreen("auth");
                say("#loginMessage", `This site is partly updated. Missing or loaded in the wrong order: ${missing.join(", ")}. Upload all site files together and refresh (Ctrl+F5).`);
                return;
            }
        }
        if (!cloud.getToken()) {
            showForm("login");
            showScreen("auth");
            return;
        }
        screens.auth.hidden = true;
        showBanner("Signing you in…");
        try {
            await refreshSession();
        } catch (error) {
            if (error.status === 401) return;                    // unauthorized event already handled it
            showForm("login");
            showScreen("auth");
            say("#loginMessage", error.message);
        } finally {
            if (!screens.auth.hidden || document.body.classList.contains("auth-locked") === false) showBanner("");
        }
    }

    start();
})();
