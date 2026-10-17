
/* ==========================================
   QAMQOR 2.0 — POLICE.JS
   ПАТРУЛЬ ҚЫЗМЕТКЕРІ
   FastAPI + Leaflet + WebSocket
========================================== */

"use strict";

let policeUser = null;
let policeTasks = [];
let policeSelectedTask = null;
let policeSelectedIncidentId = null;

let policeTasksPage = 1;
let policeTasksLimit = 20;

let policeMap = null;
let policeTaskMap = null;
let policeMapMarkers = [];

let policeSocket = null;
let policeReconnectTimer = null;


// ==========================================
// КӨМЕКШІ ФУНКЦИЯЛАР
// ==========================================

function policeEl(id) {
    return document.getElementById(id);
}

function policeSetText(id, value) {
    const element = policeEl(id);

    if (element) {
        element.textContent = value ?? "—";
    }
}

function policeItems(result) {
    if (Array.isArray(result)) {
        return result;
    }

    return Array.isArray(result?.items)
        ? result.items
        : [];
}

function policeDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString("kk-KZ");
}

function policeStatusLabel(status) {
    return {
        new: "Жаңа",
        accepted: "Қабылданды",
        active: "Орындалуда",
        success: "Аяқталды",
        cancelled: "Бас тартылды"
    }[status] || status;
}

function policePriorityLabel(priority) {
    return {
        normal: "Қалыпты",
        high: "Жоғары",
        critical: "Өте жоғары"
    }[priority] || priority;
}

function policeNotify(message, isError = false) {
    const element = policeEl("policeNotification");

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

function policeCreateText(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text ?? "—";
    return element;
}

function policeCreateButton(label, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "btn btn-primary";
    button.textContent = label;

    button.addEventListener("click", callback);

    return button;
}


// ==========================================
// БӨЛІМДЕРДІ АУЫСТЫРУ
// ==========================================

function showPoliceSection(sectionId, button = null) {
    document.querySelectorAll(".police-section")
        .forEach(section => {
            section.classList.remove("active");
            section.style.display = "none";
        });

    const selected = policeEl(sectionId);

    if (!selected) return;

    selected.classList.add("active");
    selected.style.display = "block";

    document.querySelectorAll(".sidebar-menu button")
        .forEach(item => item.classList.remove("active"));

    if (button) {
        button.classList.add("active");
    }

    if (sectionId === "policeDashboard") {
        policeLoadDashboard();
    }

    if (sectionId === "policeTasks") {
        policeLoadTasks();
    }

    if (sectionId === "policeMapSection") {
        policeInitializeMap();

        setTimeout(() => {
            policeMap?.invalidateSize();
        }, 150);
    }

    if (sectionId === "policeChat") {
        policeLoadMessages();
    }

    if (sectionId === "policeProfile") {
        policeLoadProfile();
    }
}


// ==========================================
// СТАТИСТИКА
// ==========================================

async function policeLoadDashboard() {
    try {
        const data = await apiRequest(
            "/police/dashboard"
        );

        policeSetText(
            "policeTotalTasks",
            data.total_tasks ?? 0
        );

        policeSetText(
            "policeNewTasks",
            data.new_tasks ?? 0
        );

        policeSetText(
            "policeActiveTasks",
            data.active_tasks ?? 0
        );

        policeSetText(
            "policeCompletedTasks",
            data.completed_tasks ?? 0
        );

    } catch (error) {
        policeNotify(
            "Статистика жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ТАПСЫРМАЛАРДЫ ЖҮКТЕУ
// ==========================================

async function policeLoadTasks(page = 1) {
    policeTasksPage = page;

    try {
        const result = await apiRequest(
            `/police/tasks?page=${page}&limit=${policeTasksLimit}`
        );

        policeTasks = policeItems(result);

        policeRenderTasks();
        policeRenderMapMarkers();

        return policeTasks;

    } catch (error) {
        policeNotify(
            "Тапсырмалар жүктелмеді: " +
            error.message,
            true
        );

        return [];
    }
}


// ==========================================
// ТАПСЫРМАЛАРДЫ КӨРСЕТУ
// ==========================================

function policeRenderTasks() {
    const container = policeEl("policeTasksList");

    if (!container) return;

    container.replaceChildren();

    if (!policeTasks.length) {
        container.appendChild(
            policeCreateText(
                "p",
                "Әзірге тапсырмалар жоқ."
            )
        );
        return;
    }

    policeTasks.forEach(task => {
        const card = document.createElement("div");

        card.className = "police-task-card";

        card.style.cssText = `
            padding: 18px;
            margin-bottom: 12px;
            border-radius: 12px;
            background: #17354e;
            color: white;
        `;

        card.append(
            policeCreateText(
                "h3",
                `🚨 №${task.id} — ${task.incident_title}`
            ),

            policeCreateText(
                "p",
                `📍 ${task.address}`
            ),

            policeCreateText(
                "p",
                `Басымдық: ${policePriorityLabel(task.priority)}`
            ),

            policeCreateText(
                "p",
                `Мәртебе: ${policeStatusLabel(task.status)}`
            ),

            policeCreateText(
                "p",
                `Күні: ${policeDate(task.created_at)}`
            )
        );

        card.appendChild(
            policeCreateButton(
                "Толық ақпарат",
                () => policeOpenTask(task.id)
            )
        );

        container.appendChild(card);
    });
}


// ==========================================
// ТАПСЫРМАНЫ АШУ
// ==========================================

async function policeOpenTask(taskId) {
    try {
        const task = await apiRequest(
            `/police/tasks/${taskId}`
        );

        policeSelectedTask = task;
        policeSelectedIncidentId = task.incident_id;

        policeRenderTaskDetails(task);

        if (
            task.latitude !== null &&
            task.longitude !== null &&
            Number.isFinite(Number(task.latitude)) &&
            Number.isFinite(Number(task.longitude))
        ) {
            policeShowTaskLocation(task);
        }

        await policeLoadMessages();

    } catch (error) {
        policeNotify(
            "Тапсырма ашылмады: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ТАПСЫРМА АҚПАРАТЫ
// ==========================================

function policeRenderTaskDetails(task) {
    const container = policeEl("policeTaskDetails");

    if (!container) return;

    container.replaceChildren();

    container.append(
        policeCreateText(
            "h3",
            `Тапсырма №${task.id}`
        ),

        policeCreateText(
            "p",
            `Оқиға: ${task.incident_title}`
        ),

        policeCreateText(
            "p",
            `Мекенжай: ${task.address}`
        ),

        policeCreateText(
            "p",
            `Тапсырма: ${task.description}`
        ),

        policeCreateText(
            "p",
            `Басымдық: ${policePriorityLabel(task.priority)}`
        ),

        policeCreateText(
            "p",
            `Мәртебе: ${policeStatusLabel(task.status)}`
        )
    );

    if (task.status === "new") {
        container.appendChild(
            policeCreateButton(
                "✅ Тапсырманы қабылдау",
                () => policeAcceptTask(task.id)
            )
        );
    }

    if (task.status === "accepted") {
        container.appendChild(
            policeCreateButton(
                "🚔 Орындауды бастау",
                () => policeStartTask(task.id)
            )
        );
    }

    if (task.status === "active") {
        container.appendChild(
            policeCreateButton(
                "🏁 Тапсырманы аяқтау",
                () => policeCompleteTask(task.id)
            )
        );
    }

    if (task.status === "success") {
        container.appendChild(
            policeCreateText(
                "p",
                "✅ Тапсырма орындалды"
            )
        );
    }
}


// ==========================================
// ТАПСЫРМА МӘРТЕБЕСІН ӨЗГЕРТУ
// ==========================================

async function policeChangeTaskStatus(
    taskId,
    action,
    successMessage
) {
    try {
        await apiRequest(
            `/police/tasks/${taskId}/${action}`,
            {
                method: "POST"
            }
        );

        policeNotify(successMessage);

        await Promise.all([
            policeLoadDashboard(),
            policeLoadTasks(policeTasksPage)
        ]);

        await policeOpenTask(taskId);

    } catch (error) {
        policeNotify(
            error.message,
            true
        );
    }
}

async function policeAcceptTask(taskId) {
    return policeChangeTaskStatus(
        taskId,
        "accept",
        "Тапсырма қабылданды"
    );
}

async function policeStartTask(taskId) {
    return policeChangeTaskStatus(
        taskId,
        "start",
        "Тапсырманы орындау басталды"
    );
}

async function policeCompleteTask(taskId) {
    const confirmed = confirm(
        "Тапсырманың толық орындалғанын растайсыз ба?"
    );

    if (!confirmed) return;

    return policeChangeTaskStatus(
        taskId,
        "complete",
        "Тапсырма аяқталды"
    );
}


// ==========================================
// LEAFLET КАРТАСЫ
// ==========================================

function policeInitializeMap() {
    if (typeof L === "undefined") {
        return;
    }

    const element = policeEl("policeMap");

    if (!element) return;

    if (policeMap) {
        policeMap.invalidateSize();
        return;
    }

    policeMap = L.map(element).setView(
        [48.0196, 66.9237],
        5
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "© OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(policeMap);

    policeRenderMapMarkers();
}

function policeRenderMapMarkers() {
    if (!policeMap) return;

    policeMapMarkers.forEach(marker => {
        policeMap.removeLayer(marker);
    });

    policeMapMarkers = [];

    const bounds = [];

    policeTasks.forEach(task => {
        const lat = Number(task.latitude);
        const lng = Number(task.longitude);

        if (
            task.latitude === null ||
            task.longitude === null ||
            !Number.isFinite(lat) ||
            !Number.isFinite(lng)
        ) {
            return;
        }

        const marker = L.marker(
            [lat, lng]
        ).addTo(policeMap);

        const popup = document.createElement("div");

        popup.append(
            policeCreateText(
                "strong",
                task.incident_title
            ),

            policeCreateText(
                "p",
                task.address
            )
        );

        popup.appendChild(
            policeCreateButton(
                "Тапсырманы ашу",
                () => policeOpenTask(task.id)
            )
        );

        marker.bindPopup(popup);

        policeMapMarkers.push(marker);
        bounds.push([lat, lng]);
    });

    if (bounds.length) {
        policeMap.fitBounds(bounds, {
            padding: [30, 30],
            maxZoom: 14
        });
    }
}


// ==========================================
// НАҚТЫ ТАПСЫРМАНЫҢ КАРТАСЫ
// ==========================================

function policeShowTaskLocation(task) {
    if (typeof L === "undefined") return;

    const element = policeEl("policeTaskMap");

    if (!element) return;

    const lat = Number(task.latitude);
    const lng = Number(task.longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng)
    ) {
        return;
    }

    if (!policeTaskMap) {
        policeTaskMap = L.map(element).setView(
            [lat, lng],
            15
        );

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution:
                    "© OpenStreetMap contributors",
                maxZoom: 19
            }
        ).addTo(policeTaskMap);
    }

    policeTaskMap.eachLayer(layer => {
        if (layer instanceof L.Marker) {
            policeTaskMap.removeLayer(layer);
        }
    });

    L.marker([lat, lng])
        .addTo(policeTaskMap)
        .bindPopup(task.address || "Оқиға орны");

    policeTaskMap.setView([lat, lng], 15);

    setTimeout(() => {
        policeTaskMap.invalidateSize();
    }, 200);
}


// ==========================================
// ПАТРУЛЬ ПРОФИЛІ
// ==========================================

async function policeLoadProfile() {
    try {
        const data = await apiRequest(
            "/police/profile"
        );

        policeSetText(
            "policeProfileName",
            data.full_name
        );

        policeSetText(
            "policeProfileEmail",
            data.email
        );

        policeSetText(
            "policeProfilePhone",
            data.phone
        );

        policeSetText(
            "policeProfileRole",
            "Патруль қызметкері"
        );

        const patrols = data.patrols || [];

        const container = policeEl("policePatrolInfo");

        if (container) {
            container.replaceChildren();

            patrols.forEach(patrol => {
                container.appendChild(
                    policeCreateText(
                        "p",
                        `${patrol.name} — ${patrol.city}, ${patrol.region}`
                    )
                );
            });
        }

    } catch (error) {
        policeNotify(
            "Профиль жүктелмеді: " +
            error.message,
            true
        );
    }
}


// ==========================================
// WEBSOCKET
// ==========================================

function policeConnectSocket() {
    if (
        policeSocket &&
        (
            policeSocket.readyState === WebSocket.OPEN ||
            policeSocket.readyState === WebSocket.CONNECTING
        )
    ) {
        return;
    }

    const protocol =
        location.protocol === "https:"
            ? "wss:"
            : "ws:";

    policeSocket = new WebSocket(
        `${protocol}//${location.host}/ws/chat`
    );

    policeSocket.onopen = () => {
        policeSetText(
            "policeChatStatus",
            "🟢 Байланыс орнатылды"
        );
    };

    policeSocket.onmessage = event => {
        let data;

        try {
            data = JSON.parse(event.data);
        } catch {
            return;
        }

        if (data.type === "chat") {
            if (
                Number(data.incident_id) ===
                Number(policeSelectedIncidentId)
            ) {
                policeAddMessage(
                    data.message || data
                );
            }
        }

        if (data.type === "call_signal") {
            if (
                typeof window.policeHandleCallSignal ===
                "function"
            ) {
                window.policeHandleCallSignal(data);
            }
        }

        if (data.type === "error") {
            console.warn(
                "Police WebSocket:",
                data.message
            );
        }
    };

    policeSocket.onclose = () => {
        policeSetText(
            "policeChatStatus",
            "🔴 Байланыс үзілді"
        );

        clearTimeout(policeReconnectTimer);

        policeReconnectTimer = setTimeout(
            policeConnectSocket,
            3000
        );
    };

    policeSocket.onerror = error => {
        console.error("WebSocket қатесі:", error);
    };
}


// ==========================================
// ЧАТ ХАБАРЛАМАЛАРЫН КӨРСЕТУ
// ==========================================

function policeAddMessage(message) {
    const container = policeEl("policeChatMessages");

    if (!container) return;

    const isMine =
        Number(message.sender_id) ===
        Number(policeUser?.id);

    const item = document.createElement("div");

    item.className = isMine
        ? "message sent"
        : "message received";

    item.style.cssText = `
        padding: 12px;
        margin: 9px 0;
        border-radius: 10px;
        max-width: 80%;
        overflow-wrap: anywhere;
        background: ${isMine ? "#087bd7" : "#34546d"};
        color: white;
        ${isMine ? "margin-left:auto;" : ""}
    `;

    const sender = policeCreateText(
        "strong",
        isMine
            ? "Мен"
            : (message.sender_name || "Оператор")
    );

    const text = policeCreateText(
        "p",
        message.text || ""
    );

    item.append(sender, text);

    container.appendChild(item);

    container.scrollTop = container.scrollHeight;
}


// ==========================================
// ЧАТ ТАРИХЫ
// ==========================================

async function policeLoadMessages() {
    if (!policeSelectedIncidentId) return;

    try {
        const result = await apiRequest(
            `/chat/messages?incident_id=${policeSelectedIncidentId}`
        );

        const container = policeEl("policeChatMessages");

        if (container) {
            container.replaceChildren();
        }

        policeItems(result).forEach(
            policeAddMessage
        );

    } catch (error) {
        console.error(
            "Патруль чатының қатесі:",
            error
        );
    }
}


// ==========================================
// ХАБАРЛАМА ЖІБЕРУ
// ==========================================

async function policeSendMessage() {
    const input = policeEl("policeMessageInput");

    const text = input?.value.trim();

    if (!text) return;

    if (!policeSelectedIncidentId) {
        policeNotify(
            "Алдымен тапсырманы таңдаңыз",
            true
        );
        return;
    }

    try {
        if (
            policeSocket?.readyState === WebSocket.OPEN
        ) {
            policeSocket.send(
                JSON.stringify({
                    type: "chat",
                    incident_id:
                        policeSelectedIncidentId,
                    text
                })
            );
        } else {
            await apiRequest("/chat/messages", {
                method: "POST",
                body: {
                    incident_id:
                        policeSelectedIncidentId,
                    text
                }
            });

            await policeLoadMessages();
        }

        input.value = "";

    } catch (error) {
        policeNotify(
            error.message,
            true
        );
    }
}


// ==========================================
// БЕТ ЖҮКТЕЛГЕН КЕЗДЕ
// ==========================================

document.addEventListener(
    "DOMContentLoaded",
    async () => {
        policeUser = await checkAuth(["police"]);

        if (!policeUser) return;

        policeSetText(
            "policeName",
            policeUser.full_name
        );

        const messageInput =
            policeEl("policeMessageInput");

        if (messageInput) {
            messageInput.addEventListener(
                "keydown",
                event => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        policeSendMessage();
                    }
                }
            );
        }

        await Promise.all([
            policeLoadDashboard(),
            policeLoadTasks(),
            policeLoadProfile()
        ]);

        policeInitializeMap();
        policeConnectSocket();
    }
);


// ==========================================
// ГЛОБАЛ ФУНКЦИЯЛАР
// ==========================================

window.showPoliceSection =
    showPoliceSection;

window.policeLoadDashboard =
    policeLoadDashboard;

window.policeLoadTasks =
    policeLoadTasks;

window.policeOpenTask =
    policeOpenTask;

window.policeAcceptTask =
    policeAcceptTask;

window.policeStartTask =
    policeStartTask;

window.policeCompleteTask =
    policeCompleteTask;

window.policeInitializeMap =
    policeInitializeMap;

window.policeLoadProfile =
    policeLoadProfile;

window.policeLoadMessages =
    policeLoadMessages;

window.policeSendMessage =
    policeSendMessage;
