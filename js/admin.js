/* ============================================
   QAMQOR 2.0 — ADMIN PANEL
   ӘКІМШІНІҢ БАСҚАРУ ЖҮЙЕСІ
============================================ */

"use strict";

/* ============================================
   GLOBAL VARIABLES
============================================ */

let adminMap = null;
let adminMapLayers = [];

let adminIncidentsChart = null;
let adminIncidentTypesChart = null;
let adminMonthlyChart = null;

let adminUsersPage = 1;
let adminIncidentsPage = 1;

let adminCurrentUser = null;

const ADMIN_PAGE_LIMIT = 10;


/* ============================================
   INITIALIZATION
============================================ */

document.addEventListener("DOMContentLoaded", async () => {

    try {

        const user = await checkAuth(["admin"]);

        if (!user) return;

        adminCurrentUser = user;

        adminSetText(
            "adminName",
            user.full_name || "Әкімші"
        );

        adminSetText(
            "adminProfileName",
            user.full_name || "Әкімші"
        );

        adminSetText(
            "adminProfileFullName",
            user.full_name || "—"
        );

        adminSetText(
            "adminProfileId",
            user.id ?? "—"
        );

        adminSetText(
            "adminProfileEmail",
            user.email || "—"
        );

        adminInitializeForms();

        await adminLoadDashboard();

        adminSetText(
            "adminConnectionStatus",
            "🟢 Онлайн"
        );

    } catch (error) {

        console.error("Admin initialization:", error);

        adminSetText(
            "adminConnectionStatus",
            "🔴 Қате"
        );
    }
});


/* ============================================
   HELPERS
============================================ */

function adminSetText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = String(value ?? "");
    }
}

function adminElement(tag, text = "", className = "") {

    const element = document.createElement(tag);

    element.textContent = String(text ?? "");

    if (className) {
        element.className = className;
    }

    return element;
}

function adminGetItems(data) {

    if (Array.isArray(data)) {
        return data;
    }

    return Array.isArray(data?.items)
        ? data.items
        : [];
}

function adminFormatDate(value) {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("kk-KZ");
}

function adminStatusText(status) {

    const statuses = {
        new: "🆕 Жаңа",
        active: "🚔 Орындалуда",
        success: "✅ Аяқталған",
        blocked: "🔴 Бұғатталған",
        available: "🟢 Қолжетімді",
        busy: "🟠 Тапсырмада",
        offline: "⚫ Офлайн"
    };

    return statuses[status] || status || "—";
}

function adminRoleText(role) {

    const roles = {
        citizen: "👤 Азамат",
        operator: "🎧 Оператор",
        police: "🚔 Патруль",
        admin: "⚙️ Әкімші"
    };

    return roles[role] || role || "—";
}

function adminShowError(error) {

    console.error("QAMQOR Admin:", error);

    alert(
        error?.message ||
        "Әрекетті орындау мүмкін болмады."
    );
}

function adminClearTable(tableId, colspan, message) {

    const table = document.getElementById(tableId);

    if (!table) return;

    table.replaceChildren();

    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = colspan;
    cell.textContent = message;

    row.appendChild(cell);
    table.appendChild(row);
}

function adminAppendTableRow(tableId, values, action = null) {

    const table = document.getElementById(tableId);

    if (!table) return;

    const row = document.createElement("tr");

    values.forEach(value => {

        const cell = document.createElement("td");

        cell.textContent = String(value ?? "—");

        row.appendChild(cell);
    });

    if (action) {

        const cell = document.createElement("td");

        action(cell);

        row.appendChild(cell);
    }

    table.appendChild(row);
}

function adminButton(text, handler, className = "btn btn-primary") {

    const button = adminElement(
        "button",
        text,
        className
    );

    button.type = "button";

    button.addEventListener("click", handler);

    return button;
}

function adminRenderPagination(containerId, total, currentPage, onChange) {

    const container = document.getElementById(containerId);

    if (!container) return;

    container.replaceChildren();

    const totalPages = Math.ceil(total / ADMIN_PAGE_LIMIT);

    if (totalPages <= 1) return;

    for (let page = 1; page <= totalPages; page++) {

        const button = adminButton(
            String(page),
            () => onChange(page),
            page === currentPage
                ? "btn btn-primary"
                : "btn btn-outline"
        );

        button.style.marginRight = "8px";
        button.style.marginBottom = "8px";

        container.appendChild(button);
    }
}


/* ============================================
   NAVIGATION
============================================ */

function showAdminSection(sectionId, button = null) {

    document.querySelectorAll(".admin-section")
        .forEach(section => {

            section.classList.remove("active");
        });

    const target = document.getElementById(sectionId);

    if (!target) return;

    target.classList.add("active");

    document.querySelectorAll(".sidebar-menu button")
        .forEach(item => {

            item.classList.remove("active");
        });

    if (button) {

        button.classList.add("active");

    } else {

        const matchingButton = [
            ...document.querySelectorAll(".sidebar-menu button")
        ].find(item => {

            const onclick = item.getAttribute("onclick") || "";

            return onclick.includes(`'${sectionId}'`);
        });

        matchingButton?.classList.add("active");
    }

    switch (sectionId) {

        case "dashboard":
            adminLoadDashboard();
            break;

        case "users":
            adminLoadUsers();
            break;

        case "operators":
            adminLoadOperators();
            break;

        case "patrols":
            adminLoadPatrols();
            adminLoadAvailableOfficers();
            break;

        case "incidents":
            adminLoadIncidents();
            break;

        case "adminMapSection":

            setTimeout(() => {

                adminInitializeMap();

                adminMap?.invalidateSize();

                adminRefreshMap();

            }, 150);

            break;

        case "ratings":
            adminLoadRatings();
            break;

        case "statistics":
            adminLoadStatistics();
            break;

        case "audit":
            adminLoadAudit();
            break;

        case "profile":
            adminLoadProfile();
            break;
    }
}


/* ============================================
   DASHBOARD
============================================ */

async function adminLoadDashboard() {

    try {

        const data = await apiRequest(
            "/admin/dashboard"
        );

        adminSetText(
            "adminTotalUsers",
            data.total_users ?? 0
        );

        adminSetText(
            "adminTotalOperators",
            data.total_operators ?? 0
        );

        adminSetText(
            "adminTotalPatrols",
            data.total_patrols ?? 0
        );

        adminSetText(
            "adminTotalIncidents",
            data.total_incidents ?? 0
        );

        adminSetText(
            "adminNotifications",
            data.new_incidents ?? 0
        );

        adminSetText(
            "adminSystemStatus",
            data.system_status || "Белсенді"
        );

        adminRenderLatestIncidents(
            data.latest_incidents || []
        );

        adminRenderSystemHealth(
            data.health || {}
        );

    } catch (error) {

        console.error(error);

        adminSetText(
            "adminSystemStatus",
            "Сервермен байланыс жоқ"
        );
    }
}

function adminRefreshDashboard() {

    adminLoadDashboard();
}

function adminRenderLatestIncidents(items) {

    const container = document.getElementById(
        "adminLatestIncidents"
    );

    if (!container) return;

    container.replaceChildren();

    if (!items.length) {

        container.appendChild(
            adminElement(
                "p",
                "Өтініштер жоқ"
            )
        );

        return;
    }

    items.forEach(item => {

        const button = adminButton(
            `🚨 #${item.id} — ${item.title}`,
            () => {

                showAdminSection("incidents");

                adminViewIncident(item.id);
            },
            "chat-user"
        );

        container.appendChild(button);
    });
}

function adminRenderSystemHealth(health) {

    const container = document.getElementById(
        "adminSystemHealth"
    );

    if (!container) return;

    container.replaceChildren();

    const fields = [
        ["API", health.api],
        ["Дерекқор", health.database],
        ["WebSocket", health.websocket],
        ["Сервер", health.server]
    ];

    fields.forEach(([name, value]) => {

        const paragraph = document.createElement("p");

        paragraph.style.margin = "12px 0";

        paragraph.textContent =
            `${name}: ${value ?? "Белгісіз"}`;

        container.appendChild(paragraph);
    });
}


/* ============================================
   USERS
============================================ */

async function adminLoadUsers() {

    const search =
        document.getElementById("adminUserSearch")
            ?.value || "";

    const role =
        document.getElementById("adminUserRoleFilter")
            ?.value || "";

    const status =
        document.getElementById("adminUserStatusFilter")
            ?.value || "";

    const params = new URLSearchParams({
        page: adminUsersPage,
        limit: ADMIN_PAGE_LIMIT,
        search,
        role,
        status
    });

    try {

        const data = await apiRequest(
            "/admin/users?" + params.toString()
        );

        const users = adminGetItems(data);

        adminClearTable(
            "adminUsersTable",
            7,
            users.length
                ? ""
                : "Пайдаланушылар табылмады"
        );

        if (!users.length) return;

        document.getElementById(
            "adminUsersTable"
        ).replaceChildren();

        users.forEach(user => {

            adminAppendTableRow(
                "adminUsersTable",
                [
                    user.id,
                    user.full_name,
                    user.email,
                    adminRoleText(user.role),
                    user.is_active
                        ? "🟢 Белсенді"
                        : "🔴 Бұғатталған",
                    adminFormatDate(user.created_at)
                ],
                cell => {

                    const button = adminButton(
                        user.is_active
                            ? "🔒 Бұғаттау"
                            : "🔓 Белсендіру",
                        () => adminToggleUserStatus(
                            user.id,
                            !user.is_active
                        ),
                        user.is_active
                            ? "btn btn-danger"
                            : "btn btn-success"
                    );

                    cell.appendChild(button);
                }
            );
        });

        adminRenderPagination(
            "adminUsersPagination",
            data.total ?? users.length,
            adminUsersPage,
            page => {

                adminUsersPage = page;

                adminLoadUsers();
            }
        );

    } catch (error) {

        adminClearTable(
            "adminUsersTable",
            7,
            "Пайдаланушыларды жүктеу мүмкін болмады"
        );

        console.error(error);
    }
}


/* ============================================
   BLOCK / UNBLOCK USER
============================================ */

async function adminToggleUserStatus(userId, isActive) {

    if (
        adminCurrentUser &&
        Number(userId) === Number(adminCurrentUser.id)
    ) {

        alert("Өз аккаунтыңызды бұғаттай алмайсыз!");

        return;
    }

    const action = isActive
        ? "белсендіру"
        : "бұғаттау";

    if (!confirm(`Пайдаланушыны ${action} керек пе?`)) {
        return;
    }

    try {

        await apiRequest(
            `/admin/users/${userId}/status`,
            {
                method: "PATCH",

                body: JSON.stringify({
                    is_active: isActive
                })
            }
        );

        alert("✅ Пайдаланушы мәртебесі өзгертілді!");

        await adminLoadUsers();

    } catch (error) {

        adminShowError(error);
    }
}


/* ============================================
   USER MODAL
============================================ */

function adminOpenUserModal(role = "citizen") {

    const modal = document.getElementById(
        "adminUserModal"
    );

    const form = document.getElementById(
        "adminUserForm"
    );

    if (!modal || !form) return;

    form.reset();

    document.getElementById(
        "adminNewUserRole"
    ).value = role;

    modal.classList.add("active");

    document.getElementById(
        "adminNewUserName"
    )?.focus();
}

function adminCloseUserModal() {

    document.getElementById(
        "adminUserModal"
    )?.classList.remove("active");
}

async function adminCreateUser(event) {

    event.preventDefault();

    const fullName =
        document.getElementById(
            "adminNewUserName"
        ).value.trim();

    const email =
        document.getElementById(
            "adminNewUserEmail"
        ).value.trim();

    const phone =
        document.getElementById(
            "adminNewUserPhone"
        ).value.trim();

    const role =
        document.getElementById(
            "adminNewUserRole"
        ).value;

    const password =
        document.getElementById(
            "adminNewUserPassword"
        ).value;

    if (
        !fullName ||
        !email ||
        password.length < 8
    ) {

        alert("Мәліметтерді дұрыс толтырыңыз!");

        return;
    }

    try {

        await apiRequest(
            "/admin/users",
            {
                method: "POST",

                body: JSON.stringify({
                    full_name: fullName,
                    email,
                    phone,
                    role,
                    password
                })
            }
        );

        alert("✅ Пайдаланушы қосылды!");

        adminCloseUserModal();

        await Promise.allSettled([
            adminLoadUsers(),
            adminLoadOperators(),
            adminLoadDashboard()
        ]);

    } catch (error) {

        adminShowError(error);
    }
}


/* ============================================
   OPERATORS
============================================ */

async function adminLoadOperators() {

    try {

        const data = await apiRequest(
            "/admin/operators"
        );

        const operators = adminGetItems(data);

        adminClearTable(
            "adminOperatorsTable",
            6,
            operators.length
                ? ""
                : "Операторлар жоқ"
        );

        if (!operators.length) return;

        document.getElementById(
            "adminOperatorsTable"
        ).replaceChildren();

        operators.forEach(operator => {

            adminAppendTableRow(
                "adminOperatorsTable",
                [
                    operator.id,
                    operator.full_name,
                    operator.email,
                    operator.is_active
                        ? "🟢 Белсенді"
                        : "🔴 Бұғатталған",
                    operator.incidents_count ?? 0
                ],
                cell => {

                    cell.appendChild(
                        adminButton(
                            operator.is_active
                                ? "Бұғаттау"
                                : "Белсендіру",
                            () => adminToggleOperator(
                                operator.id,
                                !operator.is_active
                            ),
                            operator.is_active
                                ? "btn btn-danger"
                                : "btn btn-success"
                        )
                    );
                }
            );
        });

    } catch (error) {

        console.error(error);

        adminClearTable(
            "adminOperatorsTable",
            6,
            "Операторларды жүктеу мүмкін болмады"
        );
    }
}

async function adminToggleOperator(id, isActive) {

    try {

        await apiRequest(
            `/admin/users/${id}/status`,
            {
                method: "PATCH",

                body: JSON.stringify({
                    is_active: isActive
                })
            }
        );

        await adminLoadOperators();

    } catch (error) {

        adminShowError(error);
    }
}


/* ============================================
   PATROLS
============================================ */

async function adminLoadPatrols() {

    try {

        const data = await apiRequest(
            "/admin/patrols"
        );

        const patrols = adminGetItems(data);

        adminRenderPatrolSummary(patrols);

        adminClearTable(
            "adminPatrolsTable",
            6,
            patrols.length
                ? ""
                : "Патрульдер жоқ"
        );

        if (!patrols.length) return;

        document.getElementById(
            "adminPatrolsTable"
        ).replaceChildren();

        patrols.forEach(patrol => {

            adminAppendTableRow(
                "adminPatrolsTable",
                [
                    patrol.id,
                    patrol.name,
                    patrol.region,
                    patrol.officer_name || "—",
                    adminStatusText(patrol.status)
                ],
                cell => {

                    const select = document.createElement("select");

                    select.className = "form-control";

                    [
                        ["available", "Қолжетімді"],
                        ["busy", "Тапсырмада"],
                        ["offline", "Офлайн"]
                    ].forEach(([value, label]) => {

                        select.appendChild(
                            new Option(label, value)
                        );
                    });

                    select.value = patrol.status;

                    select.addEventListener("change", () => {

                        adminUpdatePatrolStatus(
                            patrol.id,
                            select.value
                        );
                    });

                    cell.appendChild(select);
                }
            );
        });

    } catch (error) {

        console.error(error);

        adminClearTable(
            "adminPatrolsTable",
            6,
            "Патрульдерді жүктеу мүмкін болмады"
        );
    }
}

function adminRenderPatrolSummary(patrols) {

    const container = document.getElementById(
        "adminPatrolSummary"
    );

    if (!container) return;

    const available = patrols.filter(
        item => item.status === "available"
    ).length;

    const busy = patrols.filter(
        item => item.status === "busy"
    ).length;

    const offline = patrols.filter(
        item => item.status === "offline"
    ).length;

    container.replaceChildren();

    [
        ["🟢 Қолжетімді", available],
        ["🟠 Тапсырмада", busy],
        ["⚫ Офлайн", offline]
    ].forEach(([label, count]) => {

        const paragraph = adminElement(
            "p",
            `${label}: ${count}`
        );

        paragraph.style.margin = "15px 0";

        container.appendChild(paragraph);
    });
}

async function adminLoadAvailableOfficers() {

    const select = document.getElementById(
        "adminPatrolOfficer"
    );

    if (!select) return;

    try {

        const data = await apiRequest(
            "/admin/users?role=police&limit=100"
        );

        const officers = adminGetItems(data);

        select.replaceChildren();

        select.appendChild(
            new Option("Қызметкерді таңдаңыз", "")
        );

        officers.forEach(officer => {

            select.appendChild(
                new Option(
                    officer.full_name,
                    officer.id
                )
            );
        });

    } catch (error) {

        console.error(error);
    }
}

async function adminCreatePatrol(event) {

    event.preventDefault();

    const name =
        document.getElementById(
            "adminPatrolName"
        ).value.trim();

    const region =
        document.getElementById(
            "adminPatrolRegion"
        ).value.trim();

    const officerId =
        document.getElementById(
            "adminPatrolOfficer"
        ).value;

    const status =
        document.getElementById(
            "adminPatrolStatus"
        ).value;

    if (!name || !region || !officerId) {

        alert("Барлық міндетті жолдарды толтырыңыз!");

        return;
    }

    try {

        await apiRequest(
            "/admin/patrols",
            {
                method: "POST",

                body: JSON.stringify({
                    name,
                    region,
                    officer_id: Number(officerId),
                    status
                })
            }
        );

        alert("🚔 Патруль қосылды!");

        document.getElementById(
            "adminPatrolForm"
        ).reset();

        await Promise.allSettled([
            adminLoadPatrols(),
            adminLoadDashboard()
        ]);

    } catch (error) {

        adminShowError(error);
    }
}

async function adminUpdatePatrolStatus(id, status) {

    try {

        await apiRequest(
            `/admin/patrols/${id}/status`,
            {
                method: "PATCH",

                body: JSON.stringify({
                    status
                })
            }
        );

        await adminLoadPatrols();

    } catch (error) {

        adminShowError(error);

        await adminLoadPatrols();
    }
}


/* ============================================
   INCIDENTS
============================================ */

async function adminLoadIncidents() {

    const search =
        document.getElementById(
            "adminIncidentSearch"
        )?.value || "";

    const status =
        document.getElementById(
            "adminIncidentStatus"
        )?.value || "";

    const params = new URLSearchParams({
        page: adminIncidentsPage,
        limit: ADMIN_PAGE_LIMIT,
        search,
        status
    });

    try {

        const data = await apiRequest(
            "/admin/incidents?" + params.toString()
        );

        const incidents = adminGetItems(data);

        adminClearTable(
            "adminIncidentsTable",
            7,
            incidents.length
                ? ""
                : "Өтініштер табылмады"
        );

        if (!incidents.length) return;

        document.getElementById(
            "adminIncidentsTable"
        ).replaceChildren();

        incidents.forEach(incident => {

            adminAppendTableRow(
                "adminIncidentsTable",
                [
                    incident.id,
                    incident.title,
                    incident.citizen_name || "Азамат",
                    incident.address,
                    adminFormatDate(incident.created_at),
                    adminStatusText(incident.status)
                ],
                cell => {

                    cell.appendChild(
                        adminButton(
                            "Қарау",
                            () => adminViewIncident(
                                incident.id
                            )
                        )
                    );
                }
            );
        });

        adminRenderPagination(
            "adminIncidentsPagination",
            data.total ?? incidents.length,
            adminIncidentsPage,
            page => {

                adminIncidentsPage = page;

                adminLoadIncidents();
            }
        );

    } catch (error) {

        console.error(error);

        adminClearTable(
            "adminIncidentsTable",
            7,
            "Өтініштерді жүктеу мүмкін болмады"
        );
    }
}

async function adminViewIncident(id) {

    try {

        const incident = await apiRequest(
            `/admin/incidents/${id}`
        );

        const details = [
            `ID: ${incident.id}`,
            `Тақырыбы: ${incident.title || "—"}`,
            `Түрі: ${incident.type || "—"}`,
            `Азамат: ${incident.citizen_name || "—"}`,
            `Мекенжай: ${incident.address || "—"}`,
            `Сипаттамасы: ${incident.description || "—"}`,
            `Мәртебесі: ${adminStatusText(incident.status)}`,
            `Күні: ${adminFormatDate(incident.created_at)}`
        ];

        alert(details.join("\n"));

    } catch (error) {

        adminShowError(error);
    }
}


/* ============================================
   MAP
============================================ */

function adminInitializeMap() {

    if (adminMap) return;

    if (typeof L === "undefined") {

        console.error("Leaflet жүктелмеген");

        return;
    }

    adminMap = L.map(
        "adminLeafletMap"
    ).setView(
        [48.0196, 66.9237],
        5
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
            attribution:
                "&copy; OpenStreetMap contributors"
        }
    ).addTo(adminMap);
}

function adminClearMapLayers() {

    if (!adminMap) return;

    adminMapLayers.forEach(layer => {

        adminMap.removeLayer(layer);
    });

    adminMapLayers = [];
}

async function adminRefreshMap() {

    adminInitializeMap();

    adminClearMapLayers();

    await Promise.allSettled([
        adminShowIncidentsOnMap(false),
        adminShowPatrolsOnMap(false)
    ]);
}

async function adminShowIncidentsOnMap(clearExisting = true) {

    try {

        adminInitializeMap();

        if (!adminMap) return;

        if (clearExisting) {
            adminClearMapLayers();
        }

        const data = await apiRequest(
            "/admin/map/incidents"
        );

        const incidents = adminGetItems(data);

        incidents.forEach(incident => {

            const latitude = Number(
                incident.latitude
            );

            const longitude = Number(
                incident.longitude
            );

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                return;
            }

            const marker = L.marker([
                latitude,
                longitude
            ]).addTo(adminMap);

            const popup = document.createElement("div");

            popup.append(
                adminElement(
                    "strong",
                    "🚨 " + (incident.title || "Оқиға")
                ),
                adminElement(
                    "p",
                    incident.address || ""
                )
            );

            marker.bindPopup(popup);

            adminMapLayers.push(marker);
        });

    } catch (error) {

        console.error("Оқиғалар картасы:", error);
    }
}

async function adminShowPatrolsOnMap(clearExisting = true) {

    try {

        adminInitializeMap();

        if (!adminMap) return;

        if (clearExisting) {
            adminClearMapLayers();
        }

        const data = await apiRequest(
            "/admin/map/patrols"
        );

        const patrols = adminGetItems(data);

        patrols.forEach(patrol => {

            const latitude = Number(
                patrol.latitude
            );

            const longitude = Number(
                patrol.longitude
            );

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                return;
            }

            const marker = L.marker([
                latitude,
                longitude
            ]).addTo(adminMap);

            const popup = document.createElement("div");

            popup.append(
                adminElement(
                    "strong",
                    "🚔 " + (patrol.name || "Патруль")
                ),
                adminElement(
                    "p",
                    patrol.region || ""
                )
            );

            marker.bindPopup(popup);

            adminMapLayers.push(marker);
        });

    } catch (error) {

        console.error("Патрульдер картасы:", error);
    }
}


/* ============================================
   RATINGS
============================================ */

async function adminLoadRatings() {

    try {

        const data = await apiRequest(
            "/admin/ratings"
        );

        const ratings = adminGetItems(data);

        adminSetText(
            "adminAverageRating",
            Number(data.average ?? 0).toFixed(1)
        );

        adminSetText(
            "adminTotalRatings",
            data.total ?? ratings.length
        );

        adminSetText(
            "adminPositiveRatings",
            data.positive ?? 0
        );

        const container = document.getElementById(
            "adminRatingsList"
        );

        if (!container) return;

        container.replaceChildren();

        if (!ratings.length) {

            container.appendChild(
                adminElement(
                    "p",
                    "Пікірлер әлі жоқ"
                )
            );

            return;
        }

        ratings.forEach(rating => {

            const card = document.createElement("div");

            card.className = "admin-rating-card";

            const name = adminElement(
                "strong",
                rating.citizen_name || "Азамат"
            );

            const stars = adminElement(
                "div",
                "⭐".repeat(
                    Math.max(
                        0,
                        Math.min(
                            5,
                            Number(rating.rating) || 0
                        )
                    )
                ),
                "stars"
            );

            const comment = adminElement(
                "p",
                rating.comment || "Пікір қалдырылмаған"
            );

            const date = adminElement(
                "small",
                adminFormatDate(rating.created_at)
            );

            card.append(
                name,
                stars,
                comment,
                date
            );

            container.appendChild(card);
        });

    } catch (error) {

        console.error("Пікірлер қатесі:", error);
    }
}


/* ============================================
   STATISTICS
============================================ */

async function adminLoadStatistics() {

    try {

        const data = await apiRequest(
            "/admin/statistics"
        );

        adminSetText(
            "adminStatsTotal",
            data.total ?? 0
        );

        adminSetText(
            "adminStatsNew",
            data.new ?? 0
        );

        adminSetText(
            "adminStatsActive",
            data.active ?? 0
        );

        adminSetText(
            "adminStatsCompleted",
            data.completed ?? 0
        );

        adminRenderCharts(data);

    } catch (error) {

        console.error("Статистика қатесі:", error);
    }
}

function adminRenderCharts(data) {

    if (typeof Chart === "undefined") {
        return;
    }

    const incidentsCanvas = document.getElementById(
        "adminIncidentsChart"
    );

    if (incidentsCanvas) {

        adminIncidentsChart?.destroy();

        adminIncidentsChart = new Chart(
            incidentsCanvas,
            {
                type: "doughnut",

                data: {
                    labels: [
                        "Жаңа",
                        "Орындалуда",
                        "Аяқталған"
                    ],

                    datasets: [{
                        data: [
                            data.new ?? 0,
                            data.active ?? 0,
                            data.completed ?? 0
                        ],

                        backgroundColor: [
                            "#087cff",
                            "#ffb020",
                            "#12c784"
                        ]
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    plugins: {
                        legend: {
                            labels: {
                                color: "#ffffff"
                            }
                        }
                    }
                }
            }
        );
    }

    const typesCanvas = document.getElementById(
        "adminIncidentTypesChart"
    );

    if (typesCanvas) {

        adminIncidentTypesChart?.destroy();

        const types = data.incident_types || {};

        adminIncidentTypesChart = new Chart(
            typesCanvas,
            {
                type: "bar",

                data: {
                    labels: Object.keys(types),

                    datasets: [{
                        label: "Оқиғалар саны",
                        data: Object.values(types),
                        backgroundColor: "#087cff"
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    scales: {
                        x: {
                            ticks: {
                                color: "#ffffff"
                            }
                        },

                        y: {
                            beginAtZero: true,

                            ticks: {
                                color: "#ffffff"
                            }
                        }
                    },

                    plugins: {
                        legend: {
                            labels: {
                                color: "#ffffff"
                            }
                        }
                    }
                }
            }
        );
    }

    const monthlyCanvas = document.getElementById(
        "adminMonthlyChart"
    );

    if (monthlyCanvas) {

        adminMonthlyChart?.destroy();

        const monthly = data.monthly || [];

        adminMonthlyChart = new Chart(
            monthlyCanvas,
            {
                type: "line",

                data: {
                    labels: monthly.map(
                        item => item.month
                    ),

                    datasets: [{
                        label: "Өтініштер саны",

                        data: monthly.map(
                            item => item.count
                        ),

                        borderColor: "#087cff",
                        backgroundColor: "#087cff",
                        tension: 0.3
                    }]
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    scales: {
                        x: {
                            ticks: {
                                color: "#ffffff"
                            }
                        },

                        y: {
                            beginAtZero: true,

                            ticks: {
                                color: "#ffffff"
                            }
                        }
                    },

                    plugins: {
                        legend: {
                            labels: {
                                color: "#ffffff"
                            }
                        }
                    }
                }
            }
        );
    }
}


/* ============================================
   AUDIT LOG
============================================ */

async function adminLoadAudit() {

    const search =
        document.getElementById(
            "adminAuditSearch"
        )?.value || "";

    const action =
        document.getElementById(
            "adminAuditAction"
        )?.value || "";

    const params = new URLSearchParams({
        search,
        action,
        limit: 100
    });

    try {

        const data = await apiRequest(
            "/admin/audit?" + params.toString()
        );

        const items = adminGetItems(data);

        adminClearTable(
            "adminAuditTable",
            5,
            items.length
                ? ""
                : "Журнал бос"
        );

        if (!items.length) return;

        document.getElementById(
            "adminAuditTable"
        ).replaceChildren();

        items.forEach(item => {

            adminAppendTableRow(
                "adminAuditTable",
                [
                    item.id,
                    item.user_name || "Жүйе",
                    item.action,
                    item.description,
                    adminFormatDate(item.created_at)
                ]
            );
        });

    } catch (error) {

        console.error(error);

        adminClearTable(
            "adminAuditTable",
            5,
            "Журналды жүктеу мүмкін болмады"
        );
    }
}


/* ============================================
   PROFILE
============================================ */

async function adminLoadProfile() {

    try {

        const user = await apiRequest(
            "/auth/me"
        );

        adminSetText(
            "adminProfileName",
            user.full_name || "Әкімші"
        );

        adminSetText(
            "adminProfileFullName",
            user.full_name || "—"
        );

        adminSetText(
            "adminProfileId",
            user.id ?? "—"
        );

        adminSetText(
            "adminProfileEmail",
            user.email || "—"
        );

    } catch (error) {

        console.error(error);
    }
}


/* ============================================
   FORM EVENTS
============================================ */

function adminInitializeForms() {

    const userForm = document.getElementById(
        "adminUserForm"
    );

    if (userForm) {

        userForm.addEventListener(
            "submit",
            adminCreateUser
        );
    }

    const patrolForm = document.getElementById(
        "adminPatrolForm"
    );

    if (patrolForm) {

        patrolForm.addEventListener(
            "submit",
            adminCreatePatrol
        );
    }

    const modal = document.getElementById(
        "adminUserModal"
    );

    if (modal) {

        modal.addEventListener("click", event => {

            if (event.target === modal) {
                adminCloseUserModal();
            }
        });
    }

    document.addEventListener("keydown", event => {

        if (event.key === "Escape") {
            adminCloseUserModal();
        }
    });
}