
/* ==========================================
   QAMQOR 2.0 — ADMIN.JS
   ӘКІМШІ ПАНЕЛІ
   FastAPI + SQLite
========================================== */

"use strict";

let adminUser = null;
let adminUsersPage = 1;
let adminIncidentsPage = 1;

const ADMIN_PAGE_SIZE = 100;


// ==========================================
// КӨМЕКШІ ФУНКЦИЯЛАР
// ==========================================

function adminEl(id) {
    return document.getElementById(id);
}

function adminSetText(id, value) {
    const element = adminEl(id);

    if (element) {
        element.textContent = value ?? "—";
    }
}

function adminItems(result) {
    if (Array.isArray(result)) return result;

    return Array.isArray(result?.items)
        ? result.items
        : [];
}

function adminDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString("kk-KZ");
}

function adminStatus(status) {
    return {
        new: "Жаңа",
        accepted: "Қабылданды",
        active: "Орындалуда",
        success: "Аяқталды",
        cancelled: "Бас тартылды",
        free: "Бос",
        busy: "Бос емес"
    }[status] || status;
}

function adminRole(role) {
    return {
        citizen: "Азамат",
        operator: "102 операторы",
        police: "Патруль",
        admin: "Әкімші"
    }[role] || role;
}

function adminNotify(message, isError = false) {
    const element = adminEl("adminNotification");

    if (element) {
        element.textContent = message;
        element.style.display = "block";
        element.style.color = isError
            ? "#ff929b"
            : "#69e0ab";
    } else {
        alert(message);
    }
}

function adminCreateText(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text ?? "—";
    return element;
}


// ==========================================
// БӨЛІМДЕРДІ АУЫСТЫРУ
// ==========================================

function showAdminSection(sectionId, button = null) {
    document.querySelectorAll(".admin-section")
        .forEach(section => {
            section.style.display = "none";
            section.classList.remove("active");
        });

    const selected = adminEl(sectionId);

    if (!selected) return;

    selected.style.display = "block";
    selected.classList.add("active");

    document.querySelectorAll(".sidebar-menu button")
        .forEach(item => item.classList.remove("active"));

    if (button) {
        button.classList.add("active");
    }

    const actions = {
        adminDashboard: adminLoadDashboard,
        adminUsers: adminLoadUsers,
        adminIncidents: adminLoadIncidents,
        adminPatrols: adminLoadPatrols
    };

    if (actions[sectionId]) {
        actions[sectionId]();
    }
}


// ==========================================
// ӘКІМШІ СТАТИСТИКАСЫ
// ==========================================

async function adminLoadDashboard() {
    try {
        const data = await apiRequest(
            "/admin/dashboard"
        );

        const fields = {
            adminTotalUsers: data.total_users,
            adminTotalIncidents: data.total_incidents,
            adminTotalPatrols: data.total_patrols,
            adminActiveIncidents: data.active_incidents,
            adminNewIncidents: data.new_incidents,
            adminCompletedIncidents:
                data.completed_incidents
        };

        Object.entries(fields).forEach(([id, value]) => {
            adminSetText(id, value ?? 0);
        });

        adminRenderRoleStatistics(
            data.users_by_role || []
        );

    } catch (error) {
        adminNotify(
            "Статистика жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// РӨЛДЕР БОЙЫНША СТАТИСТИКА
// ==========================================

function adminRenderRoleStatistics(items) {
    const container = adminEl("adminRoleStatistics");

    if (!container) return;

    container.replaceChildren();

    items.forEach(item => {
        const card = document.createElement("div");

        card.style.cssText = `
            padding: 14px;
            margin: 8px 0;
            border-radius: 10px;
            background: #17354e;
            color: white;
        `;

        card.append(
            adminCreateText(
                "strong",
                adminRole(item.role)
            ),

            adminCreateText(
                "p",
                `Саны: ${item.total}`
            )
        );

        container.appendChild(card);
    });
}


// ==========================================
// КЕСТЕ ҚҰРАСТЫРУ
// ==========================================

function adminRenderTable(
    containerId,
    headers,
    rows
) {
    const container = adminEl(containerId);

    if (!container) return;

    container.replaceChildren();

    if (!rows.length) {
        container.appendChild(
            adminCreateText(
                "p",
                "Деректер табылмады."
            )
        );
        return;
    }

    const wrapper = document.createElement("div");

    wrapper.style.cssText = `
        width: 100%;
        overflow-x: auto;
    `;

    const table = document.createElement("table");

    table.style.cssText = `
        width: 100%;
        border-collapse: collapse;
        color: white;
        font-size: 14px;
    `;

    const thead = document.createElement("thead");
    const headingRow = document.createElement("tr");

    headers.forEach(header => {
        const th = document.createElement("th");

        th.textContent = header;

        th.style.cssText = `
            padding: 12px;
            text-align: left;
            border-bottom: 1px solid #46617b;
        `;

        headingRow.appendChild(th);
    });

    thead.appendChild(headingRow);

    const tbody = document.createElement("tbody");

    rows.forEach(row => {
        const tr = document.createElement("tr");

        row.forEach(value => {
            const td = document.createElement("td");

            td.textContent = value ?? "—";

            td.style.cssText = `
                padding: 12px;
                border-bottom: 1px solid #344e65;
                vertical-align: top;
            `;

            tr.appendChild(td);
        });

        tbody.appendChild(tr);
    });

    table.append(thead, tbody);
    wrapper.appendChild(table);
    container.appendChild(wrapper);
}


// ==========================================
// ПАЙДАЛАНУШЫЛАР ТІЗІМІ
// ==========================================

async function adminLoadUsers(page = 1) {
    adminUsersPage = page;

    const search =
        adminEl("adminUserSearch")?.value.trim() || "";

    try {
        const query = new URLSearchParams({
            page: String(page),
            limit: String(ADMIN_PAGE_SIZE),
            search
        });

        const result = await apiRequest(
            `/admin/users?${query}`
        );

        const items = adminItems(result);

        adminRenderTable(
            "adminUsersTable",
            [
                "ID",
                "Аты-жөні",
                "Email",
                "Телефон",
                "Рөлі",
                "Тіркелген күні"
            ],
            items.map(item => [
                item.id,
                item.full_name,
                item.email,
                item.phone,
                adminRole(item.role),
                adminDate(item.created_at)
            ])
        );

        adminSetText(
            "adminUsersCount",
            result.total ?? items.length
        );

    } catch (error) {
        adminNotify(
            "Пайдаланушылар жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ӨТІНІШТЕР ТІЗІМІ
// ==========================================

async function adminLoadIncidents(page = 1) {
    adminIncidentsPage = page;

    const search =
        adminEl("adminIncidentSearch")?.value.trim() || "";

    try {
        const query = new URLSearchParams({
            page: String(page),
            limit: String(ADMIN_PAGE_SIZE),
            search
        });

        const result = await apiRequest(
            `/admin/incidents?${query}`
        );

        const items = adminItems(result);

        adminRenderTable(
            "adminIncidentsTable",
            [
                "№",
                "Оқиға",
                "Түрі",
                "Мекенжай",
                "Азамат",
                "Мәртебе",
                "Күні"
            ],
            items.map(item => [
                item.id,
                item.title,
                item.type,
                item.address,
                item.citizen_name,
                adminStatus(item.status),
                adminDate(item.created_at)
            ])
        );

        adminSetText(
            "adminIncidentsCount",
            result.total ?? items.length
        );

    } catch (error) {
        adminNotify(
            "Өтініштер жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ПАТРУЛЬДЕР ТІЗІМІ
// ==========================================

async function adminLoadPatrols() {
    const region =
        adminEl("adminRegionFilter")?.value || "";

    const city =
        adminEl("adminCityFilter")?.value || "";

    try {
        const query = new URLSearchParams();

        if (region) query.set("region", region);
        if (city) query.set("city", city);

        const endpoint = query.toString()
            ? `/admin/patrols?${query}`
            : "/admin/patrols";

        const result = await apiRequest(endpoint);

        const items = adminItems(result);

        adminRenderTable(
            "adminPatrolsTable",
            [
                "ID",
                "Патруль",
                "Облыс",
                "Қала",
                "Аудан",
                "Мәртебе",
                "Қызметкер"
            ],
            items.map(item => [
                item.id,
                item.name,
                item.region,
                item.city,
                item.area,
                adminStatus(item.status),
                item.officer_name || "Тағайындалмаған"
            ])
        );

        adminSetText(
            "adminPatrolsCount",
            result.total ?? items.length
        );

    } catch (error) {
        adminNotify(
            "Патрульдер жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// CSV ЭКСПОРТ
// ==========================================

async function adminExportIncidents() {
    try {
        const response = await fetch(
            "/api/admin/export/incidents",
            {
                method: "GET",
                credentials: "same-origin"
            }
        );

        if (!response.ok) {
            throw new Error(
                `Экспорт қатесі: HTTP ${response.status}`
            );
        }

        const blob = await response.blob();

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = "qamqor_incidents.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
            URL.revokeObjectURL(url);
        }, 1000);

        adminNotify(
            "Өтініштер CSV форматында экспортталды"
        );

    } catch (error) {
        adminNotify(
            error.message,
            true
        );
    }
}


// ==========================================
// ІЗДЕУ
// ==========================================

function adminSearchUsers() {
    adminLoadUsers(1);
}

function adminSearchIncidents() {
    adminLoadIncidents(1);
}


// ==========================================
// БЕТ ЖҮКТЕЛГЕН КЕЗДЕ
// ==========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {
        adminUser = await checkAuth(["admin"]);

        if (!adminUser) return;

        adminSetText(
            "adminName",
            adminUser.full_name
        );

        const userSearch =
            adminEl("adminUserSearch");

        if (userSearch) {
            userSearch.addEventListener(
                "keydown",
                event => {
                    if (event.key === "Enter") {
                        adminSearchUsers();
                    }
                }
            );
        }

        const incidentSearch =
            adminEl("adminIncidentSearch");

        if (incidentSearch) {
            incidentSearch.addEventListener(
                "keydown",
                event => {
                    if (event.key === "Enter") {
                        adminSearchIncidents();
                    }
                }
            );
        }

        await Promise.all([
            adminLoadDashboard(),
            adminLoadUsers(),
            adminLoadIncidents(),
            adminLoadPatrols()
        ]);
    }
);


// ==========================================
// ГЛОБАЛ ФУНКЦИЯЛАР
// ==========================================

window.showAdminSection =
    showAdminSection;

window.adminLoadDashboard =
    adminLoadDashboard;

window.adminLoadUsers =
    adminLoadUsers;

window.adminLoadIncidents =
    adminLoadIncidents;

window.adminLoadPatrols =
    adminLoadPatrols;

window.adminExportIncidents =
    adminExportIncidents;

window.adminSearchUsers =
    adminSearchUsers;

window.adminSearchIncidents =
    adminSearchIncidents;
