"use strict";

// ==========================================
// SHOPWEB AUTHENTICATION
// ==========================================

const API_URL = "https://shopweb-api-biut.onrender.com";
const TOKEN_KEY = "shopWebAccessToken";

const authScreen = document.querySelector("#authScreen");

const loginForm = document.querySelector("#loginForm");
const registerForm = document.querySelector("#registerForm");
const forgotPasswordForm = document.querySelector("#forgotPasswordForm");
const forgotPasswordEmail = document.querySelector("#forgotPasswordEmail");
const forgotPasswordMessage = document.querySelector("#forgotPasswordMessage");
const loginMessage = document.querySelector("#loginMessage");
const registerMessage = document.querySelector("#registerMessage");


// ==========================================
// SWITCH BETWEEN LOGIN AND REGISTRATION
// ==========================================

document.querySelector("#showRegister").addEventListener("click", () => {
    loginForm.hidden = true;
    registerForm.hidden = false;

    loginMessage.textContent = "";
});

document.querySelector("#showLogin").addEventListener("click", () => {
    registerForm.hidden = true;
    loginForm.hidden = false;

    registerMessage.textContent = "";
});
document.querySelector("#showForgotPassword").addEventListener("click", () => {
    loginForm.hidden = true;
    registerForm.hidden = true;
    forgotPasswordForm.hidden = false;

    forgotPasswordEmail.value = document.querySelector("#loginEmail").value.trim();
    loginMessage.textContent = "";
    forgotPasswordMessage.textContent = "";
});

document.querySelector("#backToLogin").addEventListener("click", () => {
    forgotPasswordForm.hidden = true;
    loginForm.hidden = false;
});
// ==========================================
// REQUEST PASSWORD RESET CODE
// ==========================================

forgotPasswordForm.addEventListener("submit", async event => {
    event.preventDefault();

    const submitButton = forgotPasswordForm.querySelector('button[type="submit"]');
    const email = forgotPasswordEmail.value.trim();

    submitButton.disabled = true;
    forgotPasswordMessage.textContent = "Requesting your reset code...";

    try {
        const data = await apiRequest("/api/auth/forgot-password", {
            method: "POST",
            body: JSON.stringify({ email })
        });

        forgotPasswordMessage.textContent =
            data.message || "If an account exists for that email, a reset code has been sent.";
    } catch (error) {
        forgotPasswordMessage.textContent = error.message;
    } finally {
        submitButton.disabled = false;
    }
});
// ==========================================
// API REQUEST HELPER
// ==========================================

async function apiRequest(endpoint, options = {}) {

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(
            data.error || data.message || "Something went wrong."
        );
    }

    return data;
}


// ==========================================
// SHOW DASHBOARD
// ==========================================

function showDashboard() {

    authScreen.hidden = true;

    document.body.classList.remove("auth-locked");

}


// ==========================================
// SHOW LOGIN SCREEN
// ==========================================

function showLoginScreen() {

    sessionStorage.removeItem(TOKEN_KEY);

    authScreen.hidden = false;

    document.body.classList.add("auth-locked");

}


// ==========================================
// REGISTRATION
// ==========================================

registerForm.addEventListener("submit", async event => {

    event.preventDefault();

    registerMessage.textContent = "Creating your account...";

    const accountDetails = {

        fullName: document.querySelector("#registerName").value.trim(),

        email: document.querySelector("#registerEmail").value.trim(),

        businessName: document.querySelector("#registerBusiness").value.trim(),

        password: document.querySelector("#registerPassword").value

    };

    try {

        const data = await apiRequest("/api/auth/register", {

            method: "POST",

            body: JSON.stringify(accountDetails)

        });

        if (!data.accessToken) {
            throw new Error("Account created, but no access token was returned. Please sign in.");
        }

        sessionStorage.setItem(TOKEN_KEY, data.accessToken);

        showDashboard();

    } catch (error) {

        registerMessage.textContent = error.message;

    }

});


// ==========================================
// LOGIN
// ==========================================

loginForm.addEventListener("submit", async event => {

    event.preventDefault();

    loginMessage.textContent = "Signing in...";

    const credentials = {

        email: document.querySelector("#loginEmail").value.trim(),

        password: document.querySelector("#loginPassword").value

    };

    try {

        const data = await apiRequest("/api/auth/login", {

            method: "POST",

            body: JSON.stringify(credentials)

        });

        if (!data.accessToken) {
            throw new Error("No access token was returned.");
        }

        sessionStorage.setItem(TOKEN_KEY, data.accessToken);

        showDashboard();

    } catch (error) {

        loginMessage.textContent = error.message;

    }

});


// ==========================================
// CHECK EXISTING LOGIN SESSION
// ==========================================

async function checkAuthentication() {

    const token = sessionStorage.getItem(TOKEN_KEY);

    if (!token) {
        showLoginScreen();
        return;
    }

    try {

        await apiRequest("/api/me", {

            method: "GET",

            headers: {
                Authorization: `Bearer ${token}`
            }

        });

        showDashboard();

    } catch (error) {

        showLoginScreen();

    }

}


// ==========================================
// START AUTHENTICATION
// ==========================================

checkAuthentication();
