// ===============================
// PAGE NAVIGATION
// ===============================

function showPage(pageId, button = null) {

    const pages = document.querySelectorAll(".page");

    pages.forEach(page => {
        page.classList.remove("active");
    });

    const selectedPage = document.getElementById(pageId);

    if (selectedPage) {
        selectedPage.classList.add("active");
    }

    const menuItems = document.querySelectorAll(".menu-item");

    menuItems.forEach(item => {
        item.classList.remove("active");
    });

    if (button) {
        button.classList.add("active");
    }

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

    // Close mobile menu
    document.querySelector(".sidebar").classList.remove("open");
}


// ===============================
// MOBILE SIDEBAR
// ===============================

function toggleSidebar() {

    const sidebar = document.querySelector(".sidebar");

    sidebar.classList.toggle("open");
}


// ===============================
// TOAST
// ===============================

function showToast(message) {

    const toast = document.getElementById("toast");

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2500);
}


// ===============================
// NOTIFICATIONS
// ===============================

function showNotifications() {

    showToast("У вас 3 новых уведомления 🔔");
}


// ===============================
// LOGOUT
// ===============================

function logout() {

    const answer = confirm(
        "Вы действительно хотите выйти из системы?"
    );

    if (answer) {

        showToast("Вы вышли из системы");

        setTimeout(() => {
            location.reload();
        }, 1000);
    }
}


// ===============================
// GPA CALCULATOR
// ===============================

function calculateGPA() {

    const inputs = document.querySelectorAll(
        ".gpa-row input"
    );

    let totalPoints = 0;
    let totalCredits = 0;

    inputs.forEach(input => {

        const grade = Number(input.value);
        const credit = Number(input.dataset.credit);

        let point = 0;

        if (grade >= 95) {
            point = 4.0;
        }
        else if (grade >= 90) {
            point = 3.67;
        }
        else if (grade >= 85) {
            point = 3.33;
        }
        else if (grade >= 80) {
            point = 3.0;
        }
        else if (grade >= 75) {
            point = 2.67;
        }
        else if (grade >= 70) {
            point = 2.33;
        }
        else if (grade >= 65) {
            point = 2.0;
        }
        else if (grade >= 60) {
            point = 1.67;
        }
        else {
            point = 0;
        }

        totalPoints += point * credit;
        totalCredits += credit;
    });

    const gpa =
        totalCredits > 0
            ? totalPoints / totalCredits
            : 0;

    document.getElementById("gpaResult").textContent =
        gpa.toFixed(2);

    showToast("GPA рассчитан успешно 📊");
}


// ===============================
// SEARCH
// ===============================

function searchPage() {

    const input =
        document.getElementById("searchInput");

    const value =
        input.value.toLowerCase().trim();

    if (value.length < 2) {
        return;
    }

    const pages =
        document.querySelectorAll(".page");

    let found = false;

    pages.forEach(page => {

        const text =
            page.innerText.toLowerCase();

        if (text.includes(value)) {

            pages.forEach(p =>
                p.classList.remove("active")
            );

            page.classList.add("active");

            found = true;
        }
    });

    if (!found) {
        showToast("Ничего не найдено");
    }
}


// ===============================
// MATERIALS
// ===============================

function openMaterial(name) {

    showToast(
        "Открываем учебные материалы: " + name
    );
}


// ===============================
// COURSE REGISTRATION
// ===============================

function registerCourse(button) {

    button.textContent = "✓ Зарегистрировано";

    button.style.background = "#e7f8ef";
    button.style.color = "#18a66a";

    button.disabled = true;

    showToast(
        "Дисциплина добавлена в учебный план"
    );
}


// ===============================
// PERSONAL DATA
// ===============================

function editPersonal() {

    showToast(
        "Режим редактирования личных данных"
    );
}


// ===============================
// TRANSCRIPT
// ===============================

function downloadTranscript() {

    const transcriptText = `
ALMAU
Almaty Management University

ТРАНСКРИПТ

Студент:
Мадихова Аягоз Салауатовна

Student ID:
CS-2111

Программа:
Computer Science

GPA:
3.72

Дисциплины:

ICT — 86 — B+
Python for Data Analysis — 92 — A-
Cybersecurity — 93 — A-
Database Management — 90 — A-
Web Technologies — 92 — A-
`;

    const blob = new Blob(
        [transcriptText],
        {
            type: "text/plain;charset=utf-8"
        }
    );

    const url =
        URL.createObjectURL(blob);

    const link =
        document.createElement("a");

    link.href = url;
    link.download = "ALMAU_Transcript.txt";

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    showToast("Транскрипт скачан 📄");
}


// ===============================
// LOCAL STORAGE
// ===============================

function saveStudentData() {

    const student = {

        name: "Мадихова Аягоз Салауатовна",

        studentId: "CS-2111",

        program: "Computer Science",

        course: 2,

        group: "CS-2111",

        gpa: 3.72

    };

    localStorage.setItem(
        "studentData",
        JSON.stringify(student)
    );
}


function loadStudentData() {

    const data =
        localStorage.getItem("studentData");

    if (!data) {

        saveStudentData();

        return;
    }

    const student =
        JSON.parse(data);

    console.log(
        "Student data:",
        student
    );
}


// ===============================
// CURRENT PAGE
// ===============================

function setInitialPage() {

    const pages =
        document.querySelectorAll(".page");

    pages.forEach(page =>
        page.classList.remove("active")
    );

    document
        .getElementById("dashboard")
        .classList.add("active");
}


// ===============================
// START
// ===============================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        setInitialPage();

        loadStudentData();

        console.log(
            "ALMAU Student System запущен"
        );

    }
);