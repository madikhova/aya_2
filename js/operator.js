
/* ==========================================
   QAMQOR 2.0 — OPERATOR.JS
   102 ОПЕРАТОРЫ
   FastAPI + SQLite + WebSocket
========================================== */

"use strict";

let operatorUser = null;
let operatorIncidents = [];
let operatorSelectedIncidentId = null;
let operatorSocket = null;
let operatorReconnectTimer = null;


// ==========================================
// КӨМЕКШІ ФУНКЦИЯЛАР
// ==========================================

function operatorEl(id) {
    return document.getElementById(id);
}

function operatorSetText(id, value) {
    const element = operatorEl(id);

    if (element) {
        element.textContent = value ?? "—";
    }
}

function operatorItems(result) {
    if (Array.isArray(result)) return result;

    return Array.isArray(result?.items)
        ? result.items
        : [];
}

function operatorFormatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString("kk-KZ");
}

function operatorStatusLabel(status) {
    return {
        new: "Жаңа",
        active: "Орындалуда",
        success: "Аяқталды",
        cancelled: "Бас тартылды"
    }[status] || status;
}

function operatorPriorityLabel(priority) {
    return {
        normal: "Қалыпты",
        high: "Жоғары",
        critical: "Өте жоғары"
    }[priority] || priority;
}

function operatorNotify(message, isError = false) {
    const element = operatorEl("operatorNotification");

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


// ==========================================
// БӨЛІМДЕР АРАСЫНДА АУЫСУ
// ==========================================

function showOperatorSection(sectionId, button = null) {
    document.querySelectorAll(".operator-section")
        .forEach(section => {
            section.classList.remove("active");
            section.style.display = "none";
        });

    const selected = operatorEl(sectionId);

    if (!selected) return;

    selected.classList.add("active");
    selected.style.display = "block";

    document.querySelectorAll(".sidebar-menu button")
        .forEach(item => item.classList.remove("active"));

    if (button) {
        button.classList.add("active");
    }

    if (sectionId === "dashboard") {
        operatorLoadDashboard();
    }

    if (sectionId === "incidents") {
        operatorLoadIncidents();
    }

    if (sectionId === "chat") {
        operatorLoadMessages();
    }

    if (sectionId === "dispatch") {
        operatorLoadRegions();
        operatorLoadIncidents();
    }
}


// ==========================================
// ОПЕРАТОР СТАТИСТИКАСЫ
// ==========================================

async function operatorLoadDashboard() {
    try {
        const data = await apiRequest(
            "/operator/dashboard"
        );

        const fields = {
            totalIncidents: data.total_incidents,
            newIncidents: data.new_incidents,
            activeIncidents: data.active_incidents,
            completedIncidents: data.completed_incidents,
            freePatrols: data.free_patrols,

            operatorTotalIncidents: data.total_incidents,
            operatorNewIncidents: data.new_incidents,
            operatorActiveIncidents: data.active_incidents,
            operatorCompletedIncidents: data.completed_incidents
        };

        Object.entries(fields).forEach(([id, value]) => {
            operatorSetText(id, value ?? 0);
        });

        operatorSetText(
            "newCallBadge",
            data.new_incidents ?? 0
        );

    } catch (error) {
        operatorNotify(
            "Статистиканы жүктеу қатесі: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ӨТІНІШТЕР ТІЗІМІ
// ==========================================

async function operatorLoadIncidents() {
    try {
        const result = await apiRequest(
            "/operator/incidents?limit=100"
        );

        operatorIncidents = operatorItems(result);

        operatorRenderIncidents();
        operatorFillIncidentSelects();

        return operatorIncidents;

    } catch (error) {
        operatorNotify(
            "Шақыртулар жүктелмеді: " +
            error.message,
            true
        );

        return [];
    }
}

function operatorRenderIncidents() {
    const container =
        operatorEl("incidentsList") ||
        operatorEl("operatorIncidentsList");

    if (!container) return;

    container.replaceChildren();

    if (!operatorIncidents.length) {
        container.textContent =
            "Әзірге шақыртулар жоқ.";
        return;
    }

    operatorIncidents.forEach(incident => {
        const card = document.createElement("div");

        card.style.cssText = `
            padding: 18px;
            margin: 12px 0;
            border-radius: 12px;
            background: #17354e;
            color: white;
        `;

        const title = document.createElement("h3");
        title.textContent =
            `🚨 №${incident.id} — ${incident.title}`;

        const citizen = document.createElement("p");
        citizen.textContent =
            `Азамат: ${incident.citizen_name || "—"}`;

        const address = document.createElement("p");
        address.textContent =
            `📍 ${incident.address}`;

        const status = document.createElement("p");
        status.textContent =
            `Мәртебе: ${operatorStatusLabel(incident.status)}`;

        const date = document.createElement("p");
        date.textContent =
            operatorFormatDate(incident.created_at);

        const selectButton =
            document.createElement("button");

        selectButton.type = "button";
        selectButton.className = "btn btn-primary";
        selectButton.textContent = "Шақыртуды таңдау";

        selectButton.addEventListener("click", () => {
            operatorSelectIncident(incident.id);
        });

        card.append(
            title,
            citizen,
            address,
            status,
            date,
            selectButton
        );

        container.appendChild(card);
    });
}


// ==========================================
// ШАҚЫРТУДЫ ТАҢДАУ
// ==========================================

function operatorSelectIncident(incidentId) {
    const incident = operatorIncidents.find(
        item => Number(item.id) === Number(incidentId)
    );

    if (!incident) return;

    operatorSelectedIncidentId = incident.id;

    const incidentSelect = operatorEl("incidentSelect");
    const chatSelect = operatorEl("chatIncident");

    if (incidentSelect) {
        incidentSelect.value = String(incident.id);
    }

    if (chatSelect) {
        chatSelect.value = String(incident.id);
    }

    operatorSetText(
        "selectedIncidentTitle",
        incident.title
    );

    operatorSetText(
        "selectedIncidentAddress",
        incident.address
    );

    operatorLoadMessages();

    operatorNotify(
        `№${incident.id} шақырту таңдалды`
    );
}


// ==========================================
// SELECT ЭЛЕМЕНТТЕРІН ТОЛТЫРУ
// ==========================================

function operatorFillSelect(
    select,
    items,
    placeholder,
    valueGetter,
    labelGetter
) {
    if (!select) return;

    const previousValue = select.value;

    select.replaceChildren();

    const defaultOption =
        document.createElement("option");

    defaultOption.value = "";
    defaultOption.textContent = placeholder;

    select.appendChild(defaultOption);

    items.forEach(item => {
        const option = document.createElement("option");

        option.value = String(valueGetter(item));
        option.textContent = String(labelGetter(item));

        select.appendChild(option);
    });

    if (
        Array.from(select.options).some(
            option => option.value === previousValue
        )
    ) {
        select.value = previousValue;
    }
}

function operatorFillIncidentSelects() {
    const incidents = operatorIncidents;

    operatorFillSelect(
        operatorEl("incidentSelect"),
        incidents.filter(item =>
            item.status !== "success" &&
            item.status !== "cancelled"
        ),
        "Шақыртуды таңдаңыз",
        item => item.id,
        item => `№${item.id} — ${item.title}`
    );

    operatorFillSelect(
        operatorEl("chatIncident"),
        incidents,
        "Чат үшін шақыртуды таңдаңыз",
        item => item.id,
        item => `№${item.id} — ${item.title}`
    );

    if (operatorSelectedIncidentId) {
        const incidentSelect = operatorEl("incidentSelect");
        const chatSelect = operatorEl("chatIncident");

        if (incidentSelect) {
            incidentSelect.value =
                String(operatorSelectedIncidentId);
        }

        if (chatSelect) {
            chatSelect.value =
                String(operatorSelectedIncidentId);
        }
    }
}


// ==========================================
// ҚАЗАҚСТАН ОБЛЫСТАРЫ
// ==========================================

async function operatorLoadRegions() {
    try {
        const result = await apiRequest(
            "/operator/regions"
        );

        const regions = result.regions || [];

        operatorFillSelect(
            operatorEl("regionSelect"),
            regions,
            "Облысты таңдаңыз",
            item => item,
            item => item
        );

    } catch (error) {
        operatorNotify(
            "Облыстар жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ОБЛЫС БОЙЫНША ҚАЛАЛАР
// ==========================================

async function operatorLoadCities() {
    const region =
        operatorEl("regionSelect")?.value;

    operatorFillSelect(
        operatorEl("citySelect"),
        [],
        "Қаланы таңдаңыз",
        item => item,
        item => item
    );

    operatorFillSelect(
        operatorEl("patrolSelect"),
        [],
        "Патрульді таңдаңыз",
        item => item.id,
        item => item.name
    );

    if (!region) return;

    try {
        const result = await apiRequest(
            `/operator/cities?region=${encodeURIComponent(region)}`
        );

        operatorFillSelect(
            operatorEl("citySelect"),
            result.cities || [],
            "Қаланы таңдаңыз",
            item => item,
            item => item
        );

    } catch (error) {
        operatorNotify(
            "Қалалар жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ҚАЛА БОЙЫНША ПАТРУЛЬДЕР
// ==========================================

async function operatorLoadPatrols() {
    const region =
        operatorEl("regionSelect")?.value;

    const city =
        operatorEl("citySelect")?.value;

    if (!region || !city) return;

    try {
        const query = new URLSearchParams({
            region,
            city
        });

        const result = await apiRequest(
            `/operator/patrols?${query}`
        );

        const patrols = operatorItems(result);

        operatorFillSelect(
            operatorEl("patrolSelect"),
            patrols,
            "Патрульді таңдаңыз",
            item => item.id,
            item => (
                `${item.name} — ` +
                (item.status === "free"
                    ? "Бос"
                    : "Бос емес")
            )
        );

        const select = operatorEl("patrolSelect");

        if (select) {
            patrols.forEach(patrol => {
                const option = Array.from(
                    select.options
                ).find(item =>
                    item.value === String(patrol.id)
                );

                if (option && patrol.status !== "free") {
                    option.disabled = true;
                }
            });
        }

    } catch (error) {
        operatorNotify(
            "Патрульдер жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ПАТРУЛЬГЕ ТАПСЫРМА ЖІБЕРУ
// ==========================================

async function operatorDispatch() {
    const incidentId = Number(
        operatorEl("incidentSelect")?.value
    );

    const patrolId = Number(
        operatorEl("patrolSelect")?.value
    );

    const priority =
        operatorEl("prioritySelect")?.value ||
        "normal";

    const description =
        operatorEl("taskDescription")?.value.trim();

    if (!incidentId || !patrolId || !description) {
        operatorNotify(
            "Шақырту, патруль және тапсырма мәтінін толтырыңыз",
            true
        );
        return;
    }

    try {
        const result = await apiRequest(
            "/operator/dispatch",
            {
                method: "POST",
                body: {
                    incident_id: incidentId,
                    patrol_id: patrolId,
                    description,
                    priority
                }
            }
        );

        operatorNotify(
            `Тапсырма жіберілді: ${result.patrol_name}`
        );

        const descriptionInput =
            operatorEl("taskDescription");

        if (descriptionInput) {
            descriptionInput.value = "";
        }

        await Promise.all([
            operatorLoadDashboard(),
            operatorLoadIncidents(),
            operatorLoadPatrols()
        ]);

    } catch (error) {
        operatorNotify(
            "Тапсырма жіберілмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// WEBSOCKET БАЙЛАНЫСЫ
// ==========================================

function operatorConnectSocket() {
    if (
        operatorSocket &&
        (
            operatorSocket.readyState === WebSocket.OPEN ||
            operatorSocket.readyState === WebSocket.CONNECTING
        )
    ) {
        return;
    }

    const protocol =
        location.protocol === "https:"
            ? "wss:"
            : "ws:";

    operatorSocket = new WebSocket(
        `${protocol}//${location.host}/ws/chat`
    );

    operatorSocket.onopen = () => {
        operatorSetText(
            "operatorChatStatus",
            "🟢 Байланыс орнатылды"
        );
    };

    operatorSocket.onmessage = event => {
        let data;

        try {
            data = JSON.parse(event.data);
        } catch {
            return;
        }

        if (data.type === "chat") {
            if (
                Number(data.incident_id) ===
                Number(operatorSelectedIncidentId)
            ) {
                operatorAddMessage(
                    data.message || data
                );
            }
        }

        if (data.type === "call_signal") {
            if (
                typeof window.operatorHandleCallSignal ===
                "function"
            ) {
                window.operatorHandleCallSignal(data);
            }
        }

        if (data.type === "error") {
            console.warn(
                "Operator WebSocket:",
                data.message
            );
        }
    };

    operatorSocket.onclose = () => {
        operatorSetText(
            "operatorChatStatus",
            "🔴 Байланыс үзілді"
        );

        clearTimeout(operatorReconnectTimer);

        operatorReconnectTimer = setTimeout(
            operatorConnectSocket,
            3000
        );
    };
}


// ==========================================
// ЧАТ ХАБАРЛАМАЛАРЫ
// ==========================================

function operatorAddMessage(message) {
    const container =
        operatorEl("chatMessages");

    if (!container) return;

    const isMine =
        Number(message.sender_id) ===
        Number(operatorUser?.id);

    const item = document.createElement("div");

    item.className = isMine
        ? "message sent"
        : "message received";

    item.style.cssText = `
        padding: 12px;
        margin: 10px 0;
        border-radius: 10px;
        max-width: 80%;
        overflow-wrap: anywhere;
        background: ${isMine ? "#087bd7" : "#34546d"};
        color: white;
        ${isMine ? "margin-left:auto;" : ""}
    `;

    const sender = document.createElement("strong");
    sender.textContent = isMine
        ? "Мен"
        : (message.sender_name || "Азамат");

    const text = document.createElement("p");
    text.textContent = message.text || "";

    item.append(sender, text);
    container.appendChild(item);

    container.scrollTop = container.scrollHeight;
}


// ==========================================
// ЧАТ ТАРИХЫН ЖҮКТЕУ
// ==========================================

async function operatorLoadMessages() {
    const select = operatorEl("chatIncident");

    const incidentId = Number(
        select?.value || operatorSelectedIncidentId
    );

    if (!incidentId) return;

    operatorSelectedIncidentId = incidentId;

    try {
        const result = await apiRequest(
            `/chat/messages?incident_id=${incidentId}`
        );

        const container =
            operatorEl("chatMessages");

        if (container) {
            container.replaceChildren();
        }

        operatorItems(result).forEach(
            operatorAddMessage
        );

    } catch (error) {
        operatorNotify(
            "Чат жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ХАБАРЛАМА ЖІБЕРУ
// ==========================================

async function operatorSendMessage() {
    const input = operatorEl("chatText");

    const text = input?.value.trim();

    if (!text) return;

    const incidentId = Number(
        operatorEl("chatIncident")?.value ||
        operatorSelectedIncidentId
    );

    if (!incidentId) {
        operatorNotify(
            "Алдымен шақыртуды таңдаңыз",
            true
        );
        return;
    }

    try {
        if (
            operatorSocket?.readyState ===
            WebSocket.OPEN
        ) {
            operatorSocket.send(
                JSON.stringify({
                    type: "chat",
                    incident_id: incidentId,
                    text
                })
            );
        } else {
            await apiRequest("/chat/messages", {
                method: "POST",
                body: {
                    incident_id: incidentId,
                    text
                }
            });

            await operatorLoadMessages();
        }

        input.value = "";

    } catch (error) {
        operatorNotify(
            error.message,
            true
        );
    }
}


// ==========================================
// HTML ОҚИҒАЛАРЫН БАЙЛАНЫСТЫРУ
// ==========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {
        operatorUser = await checkAuth(["operator"]);

        if (!operatorUser) return;

        operatorSetText(
            "operatorName",
            operatorUser.full_name
        );

        const regionSelect =
            operatorEl("regionSelect");

        const citySelect =
            operatorEl("citySelect");

        const chatIncident =
            operatorEl("chatIncident");

        if (regionSelect) {
            regionSelect.addEventListener(
                "change",
                operatorLoadCities
            );
        }

        if (citySelect) {
            citySelect.addEventListener(
                "change",
                operatorLoadPatrols
            );
        }

        if (chatIncident) {
            chatIncident.addEventListener(
                "change",
                operatorLoadMessages
            );
        }

        const chatInput = operatorEl("chatText");

        if (chatInput) {
            chatInput.addEventListener(
                "keydown",
                event => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        operatorSendMessage();
                    }
                }
            );
        }

        await Promise.all([
            operatorLoadDashboard(),
            operatorLoadIncidents(),
            operatorLoadRegions()
        ]);

        operatorConnectSocket();
    }
);


// ==========================================
// ГЛОБАЛ ФУНКЦИЯЛАР
// ==========================================

window.showOperatorSection =
    showOperatorSection;

window.operatorLoadDashboard =
    operatorLoadDashboard;

window.operatorLoadIncidents =
    operatorLoadIncidents;

window.operatorLoadRegions =
    operatorLoadRegions;

window.operatorLoadCities =
    operatorLoadCities;

window.operatorLoadPatrols =
    operatorLoadPatrols;

window.operatorDispatch =
    operatorDispatch;

window.operatorSelectIncident =
    operatorSelectIncident;

window.operatorLoadMessages =
    operatorLoadMessages;

window.operatorSendMessage =
    operatorSendMessage;

window.loadOperatorIncidents = async function () {
    
window.loadOperatorIncidents = async function () {
    const container = document.getElementById("incidentsContent");

    if (!container) {
        console.error("incidentsContent табылмады");
        return;
    }

    container.textContent = "Шақыртулар жүктелуде...";

    try {
        const data = await apiRequest(
            "/operator/incidents?limit=100",
            { method: "GET" }
        );

        const incidents = Array.isArray(data)
            ? data
            : (data.items || data.incidents || []);

        container.replaceChildren();

        if (incidents.length === 0) {
            container.textContent = "Әзірге шақыртулар жоқ";
            return;
        }

        incidents.forEach(incident => {
            const card = document.createElement("div");
            card.style.cssText = `
                padding: 16px;
                margin-bottom: 12px;
                background: #10283f;
                border: 1px solid #31506b;
                border-radius: 12px;
            `;

            const title = document.createElement("h3");
            title.textContent =
                `🚨 №${incident.id} — ${incident.title || "Оқиға"}`;

            const address = document.createElement("p");
            address.textContent =
                `📍 Мекенжай: ${incident.address || "Көрсетілмеген"}`;

            const description = document.createElement("p");
            description.textContent =
                incident.description || "";

            const status = document.createElement("p");
            status.textContent =
                `Статус: ${incident.status || "new"}`;

            card.append(title, address, description, status);
            container.appendChild(card);
        });

    } catch (error) {
        console.error("Шақыртулар қатесі:", error);
        container.textContent = "Қате: " + error.message;
    }
};

loadOperatorIncidents

window.loadOperatorIncidents = async function () {
    const container =
        document.getElementById("operatorIncidentsList") ||
        document.getElementById("incidentsList") ||
        document.querySelector("#incidents .incident-list");

    if (!container) {
        console.error("Өтініштер контейнері табылмады");
        return;
    }

    container.textContent = "Шақыртулар жүктелуде...";

    try {
        const data = await apiRequest(
            "/operator/incidents?limit=100"
        );

        const items = Array.isArray(data)
            ? data
            : (data.items || data.incidents || []);

        container.replaceChildren();

        if (!items.length) {
            container.textContent = "Жаңа шақыртулар жоқ";
            return;
        }

        for (const incident of items) {
            const card = document.createElement("div");
            card.className = "incident-card";
            card.style.padding = "16px";
            card.style.marginBottom = "12px";
            card.style.background = "#10283f";
            card.style.borderRadius = "12px";

            const title = document.createElement("h3");
            title.textContent =
                `№${incident.id} — ${incident.title || "Оқиға"}`;

            const address = document.createElement("p");
            address.textContent =
                `📍 ${incident.address || "Мекенжай көрсетілмеген"}`;

            const status = document.createElement("p");
            status.textContent =
                `Статус: ${incident.status || "new"}`;

            card.append(title, address, status);
            container.appendChild(card);
        
                container.appendChild(card);
    }

} catch (error) {
    console.error("Өтініштерді жүктеу қатесі:", error);
}
};}
