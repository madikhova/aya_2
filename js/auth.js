/* ==========================================
   QAMQOR 2.0
   AUTHENTICATION SYSTEM
========================================== */

const API_URL = "/api";

const ROLE_PAGES = {
    citizen: "citizen.html",
    operator: "operator.html",
    police: "police.html",
    admin: "admin.html"
};

/* ==========================================
   ХАБАРЛАМА КӨРСЕТУ
========================================== */

function showMessage(message, type = "error", form = "login") {

    const elementId =
        form === "register" ? "registerError" : "loginError";

    const element = document.getElementById(elementId);

    if (!element) {
        console.log(message);
        return;
    }

    element.textContent = message;

    element.style.color =
        type === "success" ? "#27c97b" : "#ff4057";
}

/* ==========================================
   ФОРМАЛАРДЫ АУЫСТЫРУ
========================================== */

function showRegister() {

    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    if (!loginForm || !registerForm) return;

    loginForm.hidden = true;
    loginForm.style.display = "none";

    registerForm.hidden = false;
    registerForm.style.display = "block";

    showMessage("", "error", "register");
}

function showLogin() {

    const loginForm = document.getElementById("loginForm");
    const registerForm = document.getElementById("registerForm");

    if (!loginForm || !registerForm) return;

    registerForm.hidden = true;
    registerForm.style.display = "none";

    loginForm.hidden = false;
    loginForm.style.display = "block";

    showMessage("");
}

/* ==========================================
   API СҰРАНЫСЫ
========================================== */

async function apiRequest(endpoint, options = {}) {

    const response = await fetch(API_URL + endpoint, {

        ...options,

        credentials: "include",

        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }

    });

    let data = {};

    try {
        data = await response.json();
    } catch {
        // Сервер JSON қайтармаған жағдайда
    }

    if (!response.ok) {

        let errorMessage = "Сервер қатесі: " + response.status;

        if (typeof data.detail === "string") {
            errorMessage = data.detail;
        }

        throw new Error(errorMessage);
    }

    return data;
}

/* ==========================================
   ЖҮЙЕГЕ КІРУ
========================================== */

async function login() {

    const emailInput = document.getElementById("loginEmail");
    const passwordInput = document.getElementById("loginPassword");

    if (!emailInput || !passwordInput) return;

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password) {
        showMessage("Email және құпиясөзді енгізіңіз!");
        return;
    }

    showMessage("");

    try {

        const data = await apiRequest("/auth/login", {

            method: "POST",

            body: JSON.stringify({
                email: email,
                password: password
            })

        });

        if (!ROLE_PAGES[data.role]) {
            throw new Error("Белгісіз пайдаланушы рөлі!");
        }

        window.location.href = ROLE_PAGES[data.role];

    } catch (error) {

        showMessage(error.message);
    }
}

/* ==========================================
   ТІРКЕЛУ
========================================== */

async function register() {

    const name = document
        .getElementById("registerName")
        .value.trim();

    const email = document
        .getElementById("registerEmail")
        .value.trim()
        .toLowerCase();

    const phone = document
        .getElementById("registerPhone")
        .value.trim();

    const password = document
        .getElementById("registerPassword")
        .value;

    if (!name || !email || !password) {

        showMessage(
            "Міндетті жолдарды толтырыңыз!",
            "error",
            "register"
        );

        return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {

        showMessage(
            "Email дұрыс енгізілмеген!",
            "error",
            "register"
        );

        return;
    }

    if (password.length < 8) {

        showMessage(
            "Құпиясөз кемінде 8 таңба болуы керек!",
            "error",
            "register"
        );

        return;
    }

    showMessage("", "error", "register");

    try {

        await apiRequest("/auth/register", {

            method: "POST",

            body: JSON.stringify({
                full_name: name,
                email: email,
                phone: phone,
                password: password
            })

        });

        showLogin();

        document.getElementById("loginEmail").value = email;

        showMessage(
            "Тіркелу сәтті аяқталды! Енді жүйеге кіріңіз.",
            "success"
        );

    } catch (error) {

        showMessage(
            error.message,
            "error",
            "register"
        );
    }
}

/* ==========================================
   ДЕМО АККАУНТТАР
========================================== */

async function demoLogin(role) {

    if (!ROLE_PAGES[role]) {

        showMessage("Рөл дұрыс таңдалмаған!");
        return;
    }

    showMessage("");

    try {

        const data = await apiRequest("/auth/demo-login", {

            method: "POST",

            body: JSON.stringify({
                role: role
            })

        });

        if (data.role !== role) {

            throw new Error("Рөлге кіруге рұқсат жоқ!");
        }

        window.location.href = ROLE_PAGES[role];

    } catch (error) {

        showMessage(
            "Демо кіру қатесі: " + error.message
        );
    }
}

/* ==========================================
   ПАЙДАЛАНУШЫНЫ ТЕКСЕРУ
========================================== */

async function checkAuth(allowedRoles = []) {

    try {

        const user = await apiRequest("/auth/me");

        if (
            allowedRoles.length > 0 &&
            !allowedRoles.includes(user.role)
        ) {

            window.location.replace("index.html");
            return null;
        }

        return user;

    } catch (error) {

        console.error("Авторизация қатесі:", error);

        window.location.replace("index.html");

        return null;
    }
}

/* ==========================================
   ЖҮЙЕДЕН ШЫҒУ
========================================== */

async function logout() {

    try {

        await apiRequest("/auth/logout", {
            method: "POST"
        });

        window.location.replace("index.html");

    } catch (error) {

        alert(
            "Жүйеден шығу қатесі: " + error.message
        );
    }
}

/* ==========================================
   БАТЫРМАЛАРДЫ ҚОСУ
========================================== */

document.addEventListener("DOMContentLoaded", () => {

    /* Кіру формасы */

    const loginFormElement =
        document.getElementById("loginFormElement");

    if (loginFormElement) {

        loginFormElement.addEventListener("submit", async (event) => {

            event.preventDefault();

            await login();
        });
    }

    /* Тіркелу формасы */

    const registerFormElement =
        document.getElementById("registerFormElement");

    if (registerFormElement) {

        registerFormElement.addEventListener("submit", async (event) => {

            event.preventDefault();

            await register();
        });
    }

    /* Тіркелу бетіне ауысу */

    const showRegisterLink =
        document.getElementById("showRegister");

    if (showRegisterLink) {

        showRegisterLink.addEventListener("click", (event) => {

            event.preventDefault();

            showRegister();
        });
    }

    /* Кіру бетіне қайту */

    const showLoginLink =
        document.getElementById("showLogin");

    if (showLoginLink) {

        showLoginLink.addEventListener("click", (event) => {

            event.preventDefault();

            showLogin();
        });
    }

});