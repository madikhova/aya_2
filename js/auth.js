
"use strict";

/* =====================================
   QAMQOR 2.0 — AUTH.JS
   FastAPI + Cookie Session
===================================== */

const API_URL = "/api";

const ROLE_PAGES = {
    citizen: "/citizen.html",
    operator: "/operator.html",
    police: "/police.html",
    admin: "/admin.html"
};

const ROLE_NAMES = {
    citizen: "Азамат",
    operator: "102 операторы",
    police: "Патруль",
    admin: "Әкімші"
};

let currentQamqorUser = null;
let authBusy = false;

// API
async function apiRequest(endpoint, options = {}) {
    const {
        method = "GET",
        body,
        headers = {},
        ...rest
    } = options;

    const isFormData = body instanceof FormData;

    const requestHeaders = { ...headers };

    if (body != null && !isFormData &&
        !requestHeaders["Content-Type"]) {
        requestHeaders["Content-Type"] = "application/json";
    }

    const url = endpoint.startsWith("/api/")
        ? endpoint
        : `${API_URL}/${endpoint.replace(/^\/+/, "")}`;

    let response;

    try {
        response = await fetch(url, {
            ...rest,
            method,
            credentials: "same-origin",
            headers: requestHeaders,
            ...(body == null ? {} : {
                body: isFormData
                    ? body
                    : typeof body === "string"
                        ? body
                        : JSON.stringify(body)
            })
        });
    } catch {
        throw new Error("FastAPI серверімен байланыс жоқ");
    }

    const type = response.headers.get("content-type") || "";

    const data = type.includes("application/json")
        ? await response.json()
        : await response.text();

    if (!response.ok) {
    console.error("QAMQOR API ҚАТЕСІ", {
    url,
    method,
    status: response.status,
    response: data
});



        let message = `HTTP ${response.status}`;

        if (typeof data?.detail === "string") {
            message = data.detail;
        } else if (Array.isArray(data?.detail)) {
            message = data.detail.map(x => x.msg).join("; ");
        } else if (typeof data?.message === "string") {
            message = data.message;
        }

        throw new Error(message);
    }

    return data;
}

// Пайдаланушыны тексеру
async function getCurrentUser() {
    const data = await apiRequest("/auth/me");
    currentQamqorUser = data.user || data;
    return currentQamqorUser;
}

// Жүйеге кіру
async function login(email, password) {
    const data = await apiRequest("/auth/login", {
        method: "POST",
        body: {
            email: email.trim(),
            password
        }
    });

    const user = data.user;

    if (!user || !ROLE_PAGES[user.role]) {
        throw new Error("Пайдаланушы рөлі анықталмады");
    }

    currentQamqorUser = user;
    window.location.assign(ROLE_PAGES[user.role]);
    return data;
}

// Тіркелу
async function register(fullName, email, phone, password) {
    const data = await apiRequest("/auth/register", {
        method: "POST",
        body: {
            full_name: fullName.trim(),
            email: email.trim(),
            phone: phone.trim(),
            password
        }
    });

    const user = data.user;

    if (!user || user.role !== "citizen") {
        throw new Error("Тіркелген азаматтың рөлі анықталмады");
    }

    currentQamqorUser = user;
    window.location.assign("/citizen.html");
    return data;
}

// Демо кіру
async function demoLogin(role) {
    if (!ROLE_PAGES[role]) {
        throw new Error("Белгісіз рөл");
    }

    if (authBusy) return;
    authBusy = true;

    const errorBox = document.getElementById("loginError");
    if (errorBox) errorBox.textContent = "";

    try {
        const data = await apiRequest("/auth/demo-login", {
            method: "POST",
            body: { role }
        });

        if (!data.user || data.user.role !== role) {
            throw new Error("Сервер дұрыс рөл қайтармады");
        }

        currentQamqorUser = data.user;
        window.location.assign(ROLE_PAGES[role]);
        return data;

    } catch (error) {
        if (errorBox) {
            errorBox.textContent = "Демо кіру қатесі: " + error.message;
        } else {
            alert(error.message);
        }
    } finally {
        authBusy = false;
    }
}

// Құқықты тексеру
async function checkAuth(allowedRoles = []) {
    try {
        const user = await getCurrentUser();

        if (allowedRoles.length &&
            !allowedRoles.includes(user.role)) {
            window.location.replace(ROLE_PAGES[user.role] || "/");
            return null;
        }

        return user;
    } catch {
        window.location.replace("/");
        return null;
    }
}

// Шығу
async function logout() {
    try {
        await apiRequest("/auth/logout", {
            method: "POST"
        });
    } finally {
        currentQamqorUser = null;
        window.location.replace("/");
    }
}

function getRoleName(role) {
    return ROLE_NAMES[role] || role;
}

function getRolePage(role) {
    return ROLE_PAGES[role] || "/";
}

// Кіру формасы
async function handleLogin(event) {
    event?.preventDefault();

    if (authBusy) return;
    authBusy = true;

    const form = document.getElementById("loginFormElement");
    const button = form?.querySelector('button[type="submit"]');
    const errorBox = document.getElementById("loginError");

    if (button) button.disabled = true;
    if (errorBox) errorBox.textContent = "";

    try {
        const email = document.getElementById("loginEmail").value.trim();
        const password = document.getElementById("loginPassword").value;

        if (!email || !password) {
            throw new Error("Email мен құпиясөзді енгізіңіз");
        }

        await login(email, password);
    } catch (error) {
        if (errorBox) errorBox.textContent = error.message;
    } finally {
        authBusy = false;
        if (button) button.disabled = false;
    }
}

// Тіркелу формасы
async function handleRegister(event) {
    event?.preventDefault();

    if (authBusy) return;
    authBusy = true;

    const form = document.getElementById("registerFormElement");
    const button = form?.querySelector('button[type="submit"]');
    const errorBox = document.getElementById("registerError");

    if (button) button.disabled = true;
    if (errorBox) errorBox.textContent = "";

    try {
        const fullName = document.getElementById("registerName").value.trim();
        const email = document.getElementById("registerEmail").value.trim();
        const phone = document.getElementById("registerPhone").value.trim();
        const password = document.getElementById("registerPassword").value;

        if (fullName.length < 3) {
            throw new Error("Аты-жөні кемінде 3 таңба болуы керек");
        }

        if (password.length < 8) {
            throw new Error("Құпиясөз кемінде 8 таңба болуы керек");
        }

        await register(fullName, email, phone, password);
    } catch (error) {
        if (errorBox) errorBox.textContent = error.message;
    } finally {
        authBusy = false;
        if (button) button.disabled = false;
    }
}

// HTML-мен байланыстыру
document.addEventListener("DOMContentLoaded", () => {
    const loginSection = document.getElementById("loginForm");
    const registerSection = document.getElementById("registerForm");

    document.getElementById("showRegister")
        ?.addEventListener("click", event => {
            event.preventDefault();
            if (loginSection) loginSection.hidden = true;
            if (registerSection) registerSection.hidden = false;
        });

    document.getElementById("showLogin")
        ?.addEventListener("click", event => {
            event.preventDefault();
            if (registerSection) registerSection.hidden = true;
            if (loginSection) loginSection.hidden = false;
        });

    const loginForm = document.getElementById("loginFormElement");
    const registerForm = document.getElementById("registerFormElement");

    if (loginForm) loginForm.onsubmit = handleLogin;
    if (registerForm) registerForm.onsubmit = handleRegister;
});

// Басқа JS файлдарына қолжетімді ету
Object.assign(window, {
    apiRequest,
    getCurrentUser,
    login,
    register,
    demoLogin,
    checkAuth,
    logout,
    handleLogin,
    handleRegister,
    getRoleName,
    getRolePage
});
