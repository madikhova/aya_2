/* ==========================================
   QAMQOR 2.0 — POLICE PORTAL
   ПАТРУЛЬ ҚЫЗМЕТКЕРІ
========================================== */

// Карта
let policeMap = null;
let policeTaskMapInstance = null;
let policeMapMarkers = [];
let policeTaskMarker = null;
let policeMyLocationMarker = null;

// Геолокация
let policeLocationWatchId = null;
let policeCurrentLocation = null;

// Тапсырмалар
let policeSelectedTask = null;
let policeTasksPage = 1;

// Чат
let policeSocket = null;

// Қоңыраулар
let policePeerConnection = null;
let policeLocalStream = null;
let policeIncomingOffer = null;
let policeCallId = null;
let policeCallPeerId = null;
let policePendingIceCandidates = [];

// WebRTC
const POLICE_ICE_SERVERS = {
    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        }
    ]
};


/* ==========================================
   БЕТТІ ІСКЕ ҚОСУ
========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const user = await checkAuth(["police"]);

    if (!user) return;

    policeSetText(
        "policeName",
        user.full_name || "Қызметкер"
    );

    policeSetText(
        "policeProfileName",
        user.full_name || "Қызметкер"
    );

    policeSetText(
        "policeProfileFullName",
        user.full_name || "—"
    );

    policeSetText(
        "policeProfileId",
        user.id || "—"
    );

    policeSetText(
        "policeProfileEmail",
        user.email || "—"
    );

    policeSetText(
        "policeProfilePatrol",
        user.patrol_name || "—"
    );

    policeSetText(
        "policeProfileStatus",
        user.status || "Белсенді"
    );

    const messageInput =
        document.getElementById("policeMessageInput");

    if (messageInput) {

        messageInput.addEventListener("keydown", event => {

            if (event.key === "Enter") {
                policeSendMessage();
            }
        });
    }

    await Promise.allSettled([
        policeLoadDashboard(),
        policeLoadTasks(),
        policeLoadProfile()
    ]);

    policeConnectSocket();
});


/* ==========================================
   КӨМЕКШІ ФУНКЦИЯЛАР
========================================== */

function policeSetText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value ?? "";
    }
}

function policeCreateElement(
    tag,
    text = "",
    className = ""
) {

    const element = document.createElement(tag);

    element.textContent = String(text ?? "");

    if (className) {
        element.className = className;
    }

    return element;
}

function policeFormatDate(value) {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("kk-KZ");
}

function policeStatusText(status) {

    const statuses = {
        new: "🆕 Жаңа",
        active: "🚔 Орындалуда",
        success: "✅ Аяқталған"
    };

    return statuses[status] || status || "—";
}

function policePriorityText(priority) {

    const priorities = {
        normal: "🟢 Қалыпты",
        high: "🟠 Жоғары",
        critical: "🔴 Өте шұғыл"
    };

    return priorities[priority] || priority || "—";
}

function policeShowError(error) {

    console.error("QAMQOR Police:", error);

    alert(
        error?.message ||
        "Әрекетті орындау мүмкін болмады"
    );
}

function policeSocketSend(data) {

    if (
        !policeSocket ||
        policeSocket.readyState !== WebSocket.OPEN
    ) {
        return false;
    }

    policeSocket.send(JSON.stringify(data));

    return true;
}

function policeGetItems(data) {

    if (Array.isArray(data)) {
        return data;
    }

    return data?.items || [];
}


/* ==========================================
   БӨЛІМДЕР АРАСЫНДА АУЫСУ
========================================== */

function showPoliceSection(sectionId, button = null) {

    document.querySelectorAll(".police-section")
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
            ...document.querySelectorAll(
                ".sidebar-menu button"
            )
        ].find(item => {

            const click =
                item.getAttribute("onclick") || "";

            return click.includes(`'${sectionId}'`);
        });

        matchingButton?.classList.add("active");
    }

    switch (sectionId) {

        case "dashboard":
            policeLoadDashboard();
            break;

        case "tasks":
            policeLoadTasks();
            break;

        case "activeTask":

            setTimeout(() => {

                policeInitializeTaskMap();

                policeTaskMapInstance?.invalidateSize();

                if (policeSelectedTask) {
                    policeShowTaskLocation();
                }

            }, 150);

            break;

        case "policeMapSection":

            setTimeout(() => {

                policeInitializeMap();

                policeMap?.invalidateSize();

                policeRefreshMap();

            }, 150);

            break;

        case "history":
            policeLoadHistory();
            break;

        case "profile":
            policeLoadProfile();
            break;
    }
}


/* ==========================================
   DASHBOARD
========================================== */

async function policeLoadDashboard() {

    try {

        const data = await apiRequest(
            "/police/dashboard"
        );

        policeSetText(
            "policeTotalTasks",
            data.total || 0
        );

        policeSetText(
            "policeNewTasks",
            data.new || 0
        );

        policeSetText(
            "policeActiveTasks",
            data.active || 0
        );

        policeSetText(
            "policeCompletedTasks",
            data.completed || 0
        );

        policeSetText(
            "policeNewTaskBadge",
            data.new || 0
        );

        policeSetText(
            "policeNotifications",
            data.new || 0
        );

        policeSetText(
            "policeDutyStatus",
            data.duty_status || "Белсенді"
        );

        policeRenderLatestTasks(
            data.latest_tasks || []
        );

    } catch (error) {

        console.error(
            "Dashboard қатесі:",
            error
        );
    }
}

function policeRenderLatestTasks(items) {

    const container =
        document.getElementById("policeLatestTasks");

    if (!container) return;

    container.replaceChildren();

    if (!items.length) {

        container.appendChild(
            policeCreateElement(
                "p",
                "Қазір тапсырмалар жоқ"
            )
        );

        return;
    }

    items.forEach(task => {

        const button = policeCreateElement(
            "button",
            `🚨 #${task.id} — ${task.title}`,
            "chat-user"
        );

        button.onclick = () => {

            policeOpenTask(task.id);
        };

        container.appendChild(button);
    });
}


/* ==========================================
   ТАПСЫРМАЛАР ТІЗІМІ
========================================== */

async function policeLoadTasks() {

    const container =
        document.getElementById("policeTasksList");

    if (!container) return;

    const search =
        document.getElementById("policeTaskSearch")
            ?.value || "";

    const status =
        document.getElementById("policeTaskStatusFilter")
            ?.value || "";

    const priority =
        document.getElementById("policeTaskPriorityFilter")
            ?.value || "";

    const params = new URLSearchParams({
        page: policeTasksPage,
        limit: 10,
        search,
        status,
        priority
    });

    try {

        const data = await apiRequest(
            "/police/tasks?" + params.toString()
        );

        const tasks = policeGetItems(data);

        container.replaceChildren();

        if (!tasks.length) {

            container.appendChild(
                policeCreateElement(
                    "div",
                    "Тапсырмалар табылмады",
                    "police-empty"
                )
            );

            return;
        }

        tasks.forEach(task => {

            const card = document.createElement("div");

            card.className =
                "police-task-card " +
                (
                    task.priority === "critical"
                        ? "urgent"
                        : task.priority === "high"
                            ? "high"
                            : "normal"
                );

            const title = policeCreateElement(
                "h3",
                `🚨 #${task.id} — ${task.title}`
            );

            const address = policeCreateElement(
                "p",
                "📍 " + (task.address || "Мекенжай жоқ")
            );

            const priorityText = policeCreateElement(
                "p",
                "Басымдық: " +
                policePriorityText(task.priority)
            );

            const statusText = policeCreateElement(
                "p",
                "Мәртебесі: " +
                policeStatusText(task.status)
            );

            const description = policeCreateElement(
                "p",
                task.description || ""
            );

            const button = policeCreateElement(
                "button",
                "Толығырақ",
                "btn btn-primary"
            );

            button.style.marginTop = "12px";

            button.onclick = () => {
                policeOpenTask(task.id);
            };

            card.append(
                title,
                address,
                priorityText,
                statusText,
                description,
                button
            );

            container.appendChild(card);
        });

        policeRenderTaskPagination(
            data.total || tasks.length
        );

    } catch (error) {

        container.replaceChildren();

        container.appendChild(
            policeCreateElement(
                "div",
                "Тапсырмаларды жүктеу мүмкін болмады",
                "police-empty"
            )
        );

        console.error(error);
    }
}

function policeRenderTaskPagination(total) {

    const container =
        document.getElementById(
            "policeTaskPagination"
        );

    if (!container) return;

    container.replaceChildren();

    const totalPages = Math.ceil(total / 10);

    for (let page = 1; page <= totalPages; page++) {

        const button = policeCreateElement(
            "button",
            page,
            "btn btn-outline"
        );

        button.style.marginRight = "8px";

        button.onclick = () => {

            policeTasksPage = page;

            policeLoadTasks();
        };

        container.appendChild(button);
    }
}


/* ==========================================
   ТАПСЫРМАНЫ АШУ
========================================== */

async function policeOpenTask(taskId) {

    try {

        const task = await apiRequest(
            `/police/tasks/${taskId}`
        );

        policeSelectedTask = task;

        policeRenderActiveTask(task);

        showPoliceSection("activeTask");

    } catch (error) {

        policeShowError(error);
    }
}

function policeRenderActiveTask(task) {

    const container =
        document.getElementById(
            "policeActiveTaskDetails"
        );

    if (!container) return;

    container.replaceChildren();

    const fields = [
        ["Тапсырма ID", task.id],
        ["Тақырыбы", task.title],
        ["Оқиға түрі", task.type],
        ["Мекенжай", task.address],
        ["Сипаттамасы", task.description],
        ["Басымдық", policePriorityText(task.priority)],
        ["Мәртебесі", policeStatusText(task.status)],
        ["Күні", policeFormatDate(task.created_at)]
    ];

    fields.forEach(([label, value]) => {

        const paragraph = document.createElement("p");

        paragraph.style.margin = "12px 0";

        const strong = policeCreateElement(
            "strong",
            label + ": "
        );

        const span = policeCreateElement(
            "span",
            value || "—"
        );

        paragraph.append(strong, span);

        container.appendChild(paragraph);
    });
}


/* ==========================================
   ТАПСЫРМАНЫ ҚАБЫЛДАУ
========================================== */

async function policeAcceptTask() {

    if (!policeSelectedTask) {

        alert("Алдымен тапсырманы таңдаңыз!");

        return;
    }

    try {

        await apiRequest(
            `/police/tasks/${policeSelectedTask.id}/accept`,
            {
                method: "POST"
            }
        );

        alert("✅ Тапсырма қабылданды!");

        await policeRefreshSelectedTask();

    } catch (error) {

        policeShowError(error);
    }
}


/* ==========================================
   ОРЫНДАУДЫ БАСТАУ
========================================== */

async function policeStartTask() {

    if (!policeSelectedTask) {

        alert("Алдымен тапсырманы таңдаңыз!");

        return;
    }

    try {

        await apiRequest(
            `/police/tasks/${policeSelectedTask.id}/start`,
            {
                method: "POST"
            }
        );

        alert("🚔 Тапсырманы орындау басталды!");

        await policeRefreshSelectedTask();

    } catch (error) {

        policeShowError(error);
    }
}


/* ==========================================
   ТАПСЫРМАНЫ АЯҚТАУ
========================================== */

async function policeCompleteTask() {

    if (!policeSelectedTask) {

        alert("Алдымен тапсырманы таңдаңыз!");

        return;
    }

    const confirmed = confirm(
        "Тапсырманы аяқтағыңыз келе ме?"
    );

    if (!confirmed) return;

    try {

        await apiRequest(
            `/police/tasks/${policeSelectedTask.id}/complete`,
            {
                method: "POST"
            }
        );

        alert("✅ Тапсырма аяқталды!");

        await policeRefreshSelectedTask();

    } catch (error) {

        policeShowError(error);
    }
}

async function policeRefreshSelectedTask() {

    if (!policeSelectedTask) return;

    const taskId = policeSelectedTask.id;

    await Promise.allSettled([
        policeLoadDashboard(),
        policeLoadTasks()
    ]);

    const updated = await apiRequest(
        `/police/tasks/${taskId}`
    );

    policeSelectedTask = updated;

    policeRenderActiveTask(updated);
}


/* ==========================================
   ТАПСЫРМА БОЙЫНША ЕСЕП
========================================== */

async function policeSubmitTaskReport() {

    if (!policeSelectedTask) {

        alert("Алдымен тапсырманы таңдаңыз!");

        return;
    }

    const description =
        document.getElementById("policeTaskReport")
            ?.value.trim() || "";

    const files =
        document.getElementById("policeReportFiles")
            ?.files;

    if (!description) {

        alert("Орындалған жұмысты сипаттаңыз!");

        return;
    }

    const formData = new FormData();

    formData.append("description", description);

    if (files) {

        for (const file of files) {
            formData.append("files", file);
        }
    }

    try {

        const response = await fetch(
            API_URL +
            `/police/tasks/${policeSelectedTask.id}/report`,
            {
                method: "POST",
                credentials: "include",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.detail || "Есеп жіберілмеді"
            );
        }

        alert("📤 Есеп сәтті жіберілді!");

        document.getElementById(
            "policeTaskReport"
        ).value = "";

        document.getElementById(
            "policeReportFiles"
        ).value = "";

    } catch (error) {

        policeShowError(error);
    }
}


/* ==========================================
   КАРТАНЫ ҚОСУ
========================================== */

function policeInitializeMap() {

    if (policeMap) return;

    if (typeof L === "undefined") {

        console.error("Leaflet жүктелмеген");

        return;
    }

    policeMap = L.map(
        "policeLeafletMap"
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
    ).addTo(policeMap);
}

function policeInitializeTaskMap() {

    if (policeTaskMapInstance) return;

    if (typeof L === "undefined") return;

    policeTaskMapInstance = L.map(
        "policeTaskMap"
    ).setView(
        [43.2389, 76.8897],
        12
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
            attribution:
                "&copy; OpenStreetMap contributors"
        }
    ).addTo(policeTaskMapInstance);
}


/* ==========================================
   КАРТАДАҒЫ ТАПСЫРМАЛАР
========================================== */

async function policeRefreshMap() {

    try {

        policeInitializeMap();

        if (!policeMap) return;

        policeMapMarkers.forEach(marker => {
            policeMap.removeLayer(marker);
        });

        policeMapMarkers = [];

        const data = await apiRequest(
            "/police/map/tasks"
        );

        const tasks = policeGetItems(data);

        tasks.forEach(task => {

            const latitude = Number(task.latitude);
            const longitude = Number(task.longitude);

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                return;
            }

            const marker = L.marker([
                latitude,
                longitude
            ]).addTo(policeMap);

            const popup = document.createElement("div");

            popup.append(
                policeCreateElement(
                    "strong",
                    task.title || "Тапсырма"
                ),
                policeCreateElement(
                    "p",
                    task.address || ""
                )
            );

            marker.bindPopup(popup);

            policeMapMarkers.push(marker);
        });

    } catch (error) {

        console.error("Карта қатесі:", error);
    }
}

function policeShowAllTasksOnMap() {

    policeRefreshMap();
}


/* ==========================================
   ТАҢДАЛҒАН ОҚИҒАНЫ КАРТАДА КӨРСЕТУ
========================================== */

function policeShowTaskLocation() {

    if (!policeSelectedTask) {

        alert("Тапсырма таңдалмаған!");

        return;
    }

    policeInitializeTaskMap();

    const latitude =
        Number(policeSelectedTask.latitude);

    const longitude =
        Number(policeSelectedTask.longitude);

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
    ) {

        alert(
            "Бұл тапсырманың карта координаттары жоқ."
        );

        return;
    }

    policeTaskMapInstance.setView(
        [latitude, longitude],
        15
    );

    if (policeTaskMarker) {

        policeTaskMapInstance.removeLayer(
            policeTaskMarker
        );
    }

    policeTaskMarker = L.marker([
        latitude,
        longitude
    ]).addTo(policeTaskMapInstance);

    policeTaskMarker.bindPopup(
        "🚨 " +
        (policeSelectedTask.title || "Оқиға")
    ).openPopup();
}


/* ==========================================
   МАРШРУТ АШУ
========================================== */

function policeOpenNavigation() {

    if (!policeSelectedTask) {

        alert("Алдымен тапсырманы таңдаңыз!");

        return;
    }

    const latitude =
        Number(policeSelectedTask.latitude);

    const longitude =
        Number(policeSelectedTask.longitude);

    if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
    ) {

        alert("Оқиға координаттары жоқ!");

        return;
    }

    const url = new URL(
        "https://www.google.com/maps/dir/"
    );

    url.searchParams.set(
        "api",
        "1"
    );

    url.searchParams.set(
        "destination",
        `${latitude},${longitude}`
    );

    window.open(
        url.toString(),
        "_blank",
        "noopener,noreferrer"
    );
}


/* ==========================================
   ГЕОЛОКАЦИЯ
========================================== */

function policeGetLocation() {

    if (!navigator.geolocation) {

        alert("Геолокация қолжетімсіз!");

        return;
    }

    navigator.geolocation.getCurrentPosition(
        position => {

            policeUpdateLocation(
                position,
                false
            );

            alert(
                "📍 Орналасқан жер анықталды!"
            );
        },

        error => {

            policeShowError(error);
        },

        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 5000
        }
    );
}

function policeUpdateLocation(
    position,
    shouldSend = false
) {

    const latitude =
        position.coords.latitude;

    const longitude =
        position.coords.longitude;

    const accuracy =
        position.coords.accuracy;

    policeCurrentLocation = {
        latitude,
        longitude,
        accuracy
    };

    policeSetText(
        "policeLatitude",
        latitude.toFixed(6)
    );

    policeSetText(
        "policeLongitude",
        longitude.toFixed(6)
    );

    policeSetText(
        "policeLocationAccuracy",
        Math.round(accuracy) + " м"
    );

    policeSetText(
        "policeLocationTime",
        new Date().toLocaleTimeString("kk-KZ")
    );

    if (policeMap) {

        policeMap.setView(
            [latitude, longitude],
            15
        );

        if (policeMyLocationMarker) {

            policeMap.removeLayer(
                policeMyLocationMarker
            );
        }

        policeMyLocationMarker = L.marker([
            latitude,
            longitude
        ]).addTo(policeMap);

        policeMyLocationMarker.bindPopup(
            "📍 Менің орналасқан жерім"
        );
    }

    if (shouldSend) {

        policeSocketSend({
            type: "patrol_location",
            latitude,
            longitude,
            accuracy
        });
    }
}


/* ==========================================
   ГЕОЛОКАЦИЯМЕН БӨЛІСУ
========================================== */

function policeStartLocationSharing() {

    if (!navigator.geolocation) {

        alert("Геолокация қолжетімсіз!");

        return;
    }

    if (policeLocationWatchId !== null) {

        alert("Геолокациямен бөлісу қосулы!");

        return;
    }

    policeLocationWatchId =
        navigator.geolocation.watchPosition(

            position => {

                policeUpdateLocation(
                    position,
                    true
                );

                policeSetText(
                    "policeSharingStatus",
                    "🟢 Геолокациямен бөлісу қосулы"
                );
            },

            error => {

                console.error(error);

                policeSetText(
                    "policeSharingStatus",
                    "🔴 Геолокация қатесі"
                );
            },

            {
                enableHighAccuracy: true,
                maximumAge: 5000,
                timeout: 15000
            }
        );
}

function policeStopLocationSharing() {

    if (policeLocationWatchId !== null) {

        navigator.geolocation.clearWatch(
            policeLocationWatchId
        );

        policeLocationWatchId = null;
    }

    policeSetText(
        "policeSharingStatus",
        "🔴 Геолокациямен бөлісу өшірулі"
    );
}


/* ==========================================
   ОПЕРАТОРМЕН ЧАТ
========================================== */

function policeConnectSocket() {

    const protocol =
        location.protocol === "https:"
            ? "wss:"
            : "ws:";

    policeSocket = new WebSocket(
        `${protocol}//${location.host}/ws/chat`
    );

    policeSocket.onopen = () => {

        policeSetText(
            "policeConnectionStatus",
            "🟢 Онлайн"
        );

        policeSetText(
            "policeChatStatus",
            "🟢 Байланыс орнатылды"
        );
    };

    policeSocket.onmessage = async event => {

        try {

            const message = JSON.parse(event.data);

            if (message.type === "chat") {

                policeAddChatMessage(
                    message.text,
                    message.sender === "police"
                );
            }

            if (
                message.type === "new_task" ||
                message.type === "task_updated"
            ) {

                await Promise.allSettled([
                    policeLoadDashboard(),
                    policeLoadTasks()
                ]);
            }

            if (message.type === "call_signal") {

                await policeHandleCallSignal(
                    message
                );
            }

        } catch (error) {

            console.error(
                "WebSocket хабарламасы:",
                error
            );
        }
    };

    policeSocket.onclose = () => {

        policeSetText(
            "policeConnectionStatus",
            "🔴 Офлайн"
        );

        policeSetText(
            "policeChatStatus",
            "🔴 Байланыс үзілді"
        );
    };

    policeSocket.onerror = error => {

        console.error(
            "WebSocket қатесі:",
            error
        );
    };
}

function policeSendMessage() {

    const input =
        document.getElementById(
            "policeMessageInput"
        );

    if (!input) return;

    const text = input.value.trim();

    if (!text) return;

    const sent = policeSocketSend({
        type: "chat",
        text
    });

    if (!sent) {

        alert("Оператормен байланыс жоқ!");

        return;
    }

    policeAddChatMessage(
        text,
        true
    );

    input.value = "";
}

function policeAddChatMessage(
    text,
    isMine = false
) {

    const container =
        document.getElementById(
            "policeChatMessages"
        );

    if (!container) return;

    const message = policeCreateElement(
        "div",
        text,
        "message " +
        (isMine ? "sent" : "received")
    );

    container.appendChild(message);

    container.scrollTop =
        container.scrollHeight;
}


/* ==========================================
   АУДИО / БЕЙНЕҚОҢЫРАУ
========================================== */

async function policeStartVoiceCall() {

    await policeStartCall(false);
}

async function policeStartVideoCall() {

    await policeStartCall(true);
}

async function policeStartCall(withVideo) {

    try {

        if (
            !policeSocket ||
            policeSocket.readyState !== WebSocket.OPEN
        ) {

            throw new Error(
                "Қоңырау серверімен байланыс жоқ"
            );
        }

        policeLocalStream =
            await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: withVideo
            });

        const localVideo =
            document.getElementById(
                "policeLocalVideo"
            );

        localVideo.srcObject =
            policeLocalStream;

        policePeerConnection =
            new RTCPeerConnection(
                POLICE_ICE_SERVERS
            );

        policeLocalStream.getTracks()
            .forEach(track => {

                policePeerConnection.addTrack(
                    track,
                    policeLocalStream
                );
            });

        policePeerConnection.ontrack = event => {

            document.getElementById(
                "policeRemoteVideo"
            ).srcObject = event.streams[0];
        };

        policePeerConnection.onicecandidate = event => {

            if (!event.candidate) return;

            policeSocketSend({
                type: "call_signal",
                recipient_role: "operator",
                call_id: policeCallId,
                signal: "ice",
                candidate: event.candidate
            });
        };

        policeCallId = crypto.randomUUID();

        const offer =
            await policePeerConnection.createOffer();

        await policePeerConnection.setLocalDescription(
            offer
        );

        policeSocketSend({
            type: "call_signal",
            recipient_role: "operator",
            call_id: policeCallId,
            signal: "offer",
            sdp: offer
        });

        policeSetText(
            "policeCallStatus",
            "📞 Операторға қоңырау шалынуда..."
        );

    } catch (error) {

        policeShowError(error);

        policeEndCall();
    }
}


/* ==========================================
   КІРІС ҚОҢЫРАУ
========================================== */

async function policeHandleCallSignal(message) {

    if (message.signal === "offer") {

        policeIncomingOffer = message.sdp;

        policeCallId = message.call_id;

        policeCallPeerId = message.sender_id;

        policeSetText(
            "policeCallStatus",
            "📞 Кіріс қоңырау..."
        );

        showPoliceSection("policeCalls");

        return;
    }

    if (message.signal === "answer") {

        if (!policePeerConnection) return;

        await policePeerConnection.setRemoteDescription(
            new RTCSessionDescription(message.sdp)
        );

        for (const candidate of policePendingIceCandidates) {

            await policePeerConnection.addIceCandidate(
                new RTCIceCandidate(candidate)
            );
        }

        policePendingIceCandidates = [];

        policeSetText(
            "policeCallStatus",
            "🟢 Қоңырау қосылды"
        );
    }

    if (message.signal === "ice") {

        if (!policePeerConnection) {

            policePendingIceCandidates.push(
                message.candidate
            );

            return;
        }

        if (!policePeerConnection.remoteDescription) {

            policePendingIceCandidates.push(
                message.candidate
            );

            return;
        }

        await policePeerConnection.addIceCandidate(
            new RTCIceCandidate(
                message.candidate
            )
        );
    }

    if (message.signal === "end") {

        policeEndCall(false);
    }
}

async function policeAcceptIncomingCall() {

    if (!policeIncomingOffer) {

        alert("Кіріс қоңырау жоқ!");

        return;
    }

    try {

        const withVideo =
            policeIncomingOffer.sdp
                ?.includes("m=video");

        policeLocalStream =
            await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: Boolean(withVideo)
            });

        document.getElementById(
            "policeLocalVideo"
        ).srcObject = policeLocalStream;

        policePeerConnection =
            new RTCPeerConnection(
                POLICE_ICE_SERVERS
            );

        policeLocalStream.getTracks()
            .forEach(track => {

                policePeerConnection.addTrack(
                    track,
                    policeLocalStream
                );
            });

        policePeerConnection.ontrack = event => {

            document.getElementById(
                "policeRemoteVideo"
            ).srcObject = event.streams[0];
        };

        policePeerConnection.onicecandidate = event => {

            if (!event.candidate) return;

            policeSocketSend({
                type: "call_signal",
                recipient_id: policeCallPeerId,
                call_id: policeCallId,
                signal: "ice",
                candidate: event.candidate
            });
        };

        await policePeerConnection.setRemoteDescription(
            new RTCSessionDescription(
                policeIncomingOffer
            )
        );

        for (const candidate of policePendingIceCandidates) {

            await policePeerConnection.addIceCandidate(
                new RTCIceCandidate(candidate)
            );
        }

        policePendingIceCandidates = [];

        const answer =
            await policePeerConnection.createAnswer();

        await policePeerConnection.setLocalDescription(
            answer
        );

        policeSocketSend({
            type: "call_signal",
            recipient_id: policeCallPeerId,
            call_id: policeCallId,
            signal: "answer",
            sdp: answer
        });

        policeIncomingOffer = null;

        policeSetText(
            "policeCallStatus",
            "🟢 Қоңырау қосылды"
        );

    } catch (error) {

        policeShowError(error);

        policeEndCall();
    }
}


/* ==========================================
   МИКРОФОН / КАМЕРА
========================================== */

function policeToggleMicrophone() {

    if (!policeLocalStream) return;

    policeLocalStream.getAudioTracks()
        .forEach(track => {

            track.enabled = !track.enabled;
        });
}

function policeToggleCamera() {

    if (!policeLocalStream) return;

    policeLocalStream.getVideoTracks()
        .forEach(track => {

            track.enabled = !track.enabled;
        });
}


/* ==========================================
   ҚОҢЫРАУДЫ АЯҚТАУ
========================================== */

function policeEndCall(sendSignal = true) {

    if (sendSignal && policeCallId) {

        policeSocketSend({
            type: "call_signal",
            recipient_id: policeCallPeerId,
            recipient_role: policeCallPeerId
                ? undefined
                : "operator",
            call_id: policeCallId,
            signal: "end"
        });
    }

    if (policePeerConnection) {

        policePeerConnection.close();

        policePeerConnection = null;
    }

    if (policeLocalStream) {

        policeLocalStream.getTracks()
            .forEach(track => {

                track.stop();
            });

        policeLocalStream = null;
    }

    const localVideo =
        document.getElementById(
            "policeLocalVideo"
        );

    const remoteVideo =
        document.getElementById(
            "policeRemoteVideo"
        );

    if (localVideo) {
        localVideo.srcObject = null;
    }

    if (remoteVideo) {
        remoteVideo.srcObject = null;
    }

    policeIncomingOffer = null;
    policeCallId = null;
    policeCallPeerId = null;
    policePendingIceCandidates = [];

    policeSetText(
        "policeCallStatus",
        "🔴 Қоңырау аяқталды"
    );
}


/* ==========================================
   ТАПСЫРМАЛАР ТАРИХЫ
========================================== */

async function policeLoadHistory() {

    const table =
        document.getElementById(
            "policeHistoryTable"
        );

    if (!table) return;

    const search =
        document.getElementById(
            "policeHistorySearch"
        )?.value || "";

    const status =
        document.getElementById(
            "policeHistoryStatus"
        )?.value || "";

    const params = new URLSearchParams({
        search,
        status,
        limit: 100
    });

    try {

        const data = await apiRequest(
            "/police/history?" + params.toString()
        );

        const items = policeGetItems(data);

        table.replaceChildren();

        if (!items.length) {

            const row = document.createElement("tr");

            const cell = document.createElement("td");

            cell.colSpan = 6;

            cell.textContent =
                "Тапсырмалар тарихы бос";

            row.appendChild(cell);

            table.appendChild(row);

            return;
        }

        items.forEach(task => {

            const row = document.createElement("tr");

            [
                task.id,
                task.title,
                task.address,
                policePriorityText(task.priority),
                policeFormatDate(task.created_at),
                policeStatusText(task.status)
            ].forEach(value => {

                const cell =
                    document.createElement("td");

                cell.textContent =
                    String(value ?? "");

                row.appendChild(cell);
            });

            table.appendChild(row);
        });

    } catch (error) {

        console.error(error);
    }
}


/* ==========================================
   ПРОФИЛЬ
========================================== */

async function policeLoadProfile() {

    try {

        const user = await apiRequest(
            "/police/profile"
        );

        policeSetText(
            "policeProfileName",
            user.full_name || "Қызметкер"
        );

        policeSetText(
            "policeProfileFullName",
            user.full_name || "—"
        );

        policeSetText(
            "policeProfileId",
            user.id || "—"
        );

        policeSetText(
            "policeProfileEmail",
            user.email || "—"
        );

        policeSetText(
            "policeProfilePatrol",
            user.patrol_name || "—"
        );

        policeSetText(
            "policeProfileStatus",
            user.status || "Белсенді"
        );

    } catch (error) {

        console.error(
            "Профиль қатесі:",
            error
        );
    }
}


/* ==========================================
   БЕТТЕН ШЫҚҚАНДА ТАЗАЛАУ
========================================== */

window.addEventListener("beforeunload", () => {

    if (policeLocationWatchId !== null) {

        navigator.geolocation.clearWatch(
            policeLocationWatchId
        );
    }

    if (policePeerConnection) {

        policePeerConnection.close();
    }

    if (policeLocalStream) {

        policeLocalStream.getTracks()
            .forEach(track => track.stop());
    }

    if (policeSocket) {

        policeSocket.close();
    }
});