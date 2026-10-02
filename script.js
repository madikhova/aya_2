let selectedRole = "citizen";

function selectRole(button, role) {

    selectedRole = role;

    document
        .querySelectorAll(".role")
        .forEach(btn => btn.classList.remove("active"));

    button.classList.add("active");
}


function togglePassword() {

    const input = document.getElementById("password");

    input.type =
        input.type === "password"
        ? "text"
        : "password";
}


function loginUser() {

    const login =
        document.getElementById("login").value.trim();

    const password =
        document.getElementById("password").value.trim();

    const error =
        document.getElementById("error");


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

        localStorage.setItem(
            "qamqorRole",
            selectedRole
        );

        window.location.href =
            account.page;

    }

    else {

        error.textContent =
            "Логин немесе құпиясөз қате";

    }

}