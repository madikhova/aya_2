let selectedRole = "citizen";

function selectRole(button, role) {
    selectedRole = role;

    document.querySelectorAll(".role-btn").forEach(btn => {
        btn.classList.remove("active");
    });

    button.classList.add("active");

    const error = document.getElementById("loginError");
    if (error) error.textContent = "";
}

function togglePassword() {
    const passwordInput = document.getElementById("password");

    if (passwordInput.type === "password") {
        passwordInput.type = "text";
    } else {
        passwordInput.type = "password";
    }
}

function loginUser() {
    const login = document.getElementById("login").value.trim();
    const password = document.getElementById("password").value.trim();
    const error = document.getElementById("loginError");

    const accounts = {
        citizen: {
            login: "citizen",
            password: "1234",
            page: "citizen.html"
        },

        operator: {
            login: "operator",
            password: "1234",
            page: "operator.html"
        },

        police: {
            login: "police",
            password: "1234",
            page: "police.html"
        }
    };

    const account = accounts[selectedRole];

    if (
        login === account.login &&
        password === account.password
    ) {
        // Қолданушы рөлін сақтау
        localStorage.setItem("qamqorRole", selectedRole);

        // Кіру уақытын сақтау
        localStorage.setItem(
            "qamqorLoginTime",
            new Date().toISOString()
        );

        // Тиісті кабинетке өту
        window.location.href = account.page;

    } else {
        error.textContent = "Логин немесе құпиясөз дұрыс емес!";
    }
}

// Enter арқылы кіру
document.addEventListener("keydown", function(event) {
    if (event.key === "Enter") {
        loginUser();
    }
});

// Жүйеден шығу
function logout() {
    localStorage.removeItem("qamqorRole");
    localStorage.removeItem("qamqorLoginTime");

    window.location.href = "index.html";
}