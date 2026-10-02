const subjects = [
    {
        code: "INF1207",
        name: "Python для анализа и визуализации данных",
        credits: 5,
        rk1: 90,
        rk2: 86,
        current: 90,
        rating: 88,
        exam: 95,
        total: 91,
        letter: "A-",
        point: 3.67
    },
    {
        code: "LAW2101",
        name: "Криминология",
        credits: 5,
        rk1: 88,
        rk2: 91,
        current: 92,
        rating: 90,
        exam: 94,
        total: 92,
        letter: "A-",
        point: 3.67
    },
    {
        code: "LAW2203",
        name: "Кибербезопасность",
        credits: 5,
        rk1: 85,
        rk2: 87,
        current: 90,
        rating: 87,
        exam: 91,
        total: 89,
        letter: "B+",
        point: 3.33
    },
    {
        code: "ENG1101",
        name: "Английский язык",
        credits: 5,
        rk1: 92,
        rk2: 90,
        current: 88,
        rating: 90,
        exam: 93,
        total: 91,
        letter: "A-",
        point: 3.67
    },
    {
        code: "SOC1001",
        name: "Философия",
        credits: 5,
        rk1: 89,
        rk2: 86,
        current: 90,
        rating: 88,
        exam: 92,
        total: 90,
        letter: "A-",
        point: 3.67
    },
    {
        code: "HIS1002",
        name: "История Казахстана",
        credits: 5,
        rk1: 94,
        rk2: 90,
        current: 92,
        rating: 92,
        exam: 95,
        total: 94,
        letter: "A",
        point: 4.00
    }
];

function login() {

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value.trim();
    const error = document.getElementById("loginError");

    // Бұл тек оқу жобасына арналған demo-login.
    if (username === "" || password === "") {
        error.textContent = "Введите логин и пароль";
        return;
    }

    error.textContent = "";

    document.getElementById("loginPage").classList.add("hidden");
    document.getElementById("portal").classList.remove("hidden");

    showPage("home");
}

function logout() {

    document.getElementById("portal").classList.add("hidden");
    document.getElementById("loginPage").classList.remove("hidden");

    document.getElementById("password").value = "";
}

function showPassword() {

    const password = document.getElementById("password");
    const eye = document.getElementById("eye");

    if (password.type === "password") {

        password.type = "text";

        eye.classList.remove("fa-eye-slash");
        eye.classList.add("fa-eye");

    } else {

        password.type = "password";

        eye.classList.remove("fa-eye");
        eye.classList.add("fa-eye-slash");
    }
}

function showPage(id) {

    const pages = document.querySelectorAll(".page");

    pages.forEach(page => {
        page.classList.remove("active-page");
    });

    document.getElementById(id).classList.add("active-page");

    if (window.innerWidth <= 800) {
        document.getElementById("sidebar").classList.remove("open");
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

function toggleSidebar() {
    document.getElementById("sidebar").classList.toggle("open");
}

/* JOURNAL */

function renderGrades() {

    const table = document.getElementById("gradeTable");

    table.innerHTML = "";

    subjects.forEach((subject, index) => {

        table.innerHTML += `
            <tr>
                <td>${index + 1}</td>
                <td>${subject.name}</td>
                <td>${subject.rk1}</td>
                <td>${subject.rk2}</td>
                <td>${subject.current}</td>
                <td>${subject.rating}</td>
                <td>${subject.exam}</td>
                <td>${subject.total}</td>
                <td class="grade">${subject.letter}</td>
            </tr>
        `;
    });
}

/* TRANSCRIPT */

function renderTranscript() {

    const table = document.getElementById("transcriptTable");

    table.innerHTML = "";

    subjects.forEach(subject => {

        table.innerHTML += `
            <tr>
                <td>${subject.code}</td>
                <td>${subject.name}</td>
                <td>${subject.credits}</td>
                <td class="grade">${subject.letter}</td>
                <td>${subject.point.toFixed(2)}</td>
            </tr>
        `;
    });
}

/* GPA */

function renderGPA() {

    const table = document.getElementById("gpaTable");

    table.innerHTML = "";

    let totalPoints = 0;
    let totalCredits = 0;

    subjects.forEach(subject => {

        totalPoints += subject.point * subject.credits;
        totalCredits += subject.credits;

        table.innerHTML += `
            <tr>
                <td>${subject.name}</td>
                <td>${subject.credits}</td>
                <td class="grade">${subject.letter}</td>
                <td>${subject.point.toFixed(2)}</td>
            </tr>
        `;
    });

    const gpa = totalPoints / totalCredits;

    document.getElementById("gpaResult").textContent =
        gpa.toFixed(2);
}

renderGrades();
renderTranscript();
renderGPA();