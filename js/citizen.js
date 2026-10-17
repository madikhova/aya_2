
/* ==========================================
   QAMQOR 2.0 — CITIZEN.JS
   FastAPI + SQLite + Leaflet + WebSocket
========================================== */

"use strict";

let citizenUser = null;
let citizenIncidents = [];
let citizenSelectedIncidentId = null;

let citizenMap = null;
let citizenMarker = null;
let citizenLocation = null;

let citizenSocket = null;
let citizenReconnectTimer = null;


// ==========================================
// КӨМЕКШІ ФУНКЦИЯЛАР
// ==========================================

function citizenElement(id) {
    return document.getElementById(id);
}

function citizenSetText(id, value) {
    const element = citizenElement(id);

    if (element) {
        element.textContent = value ?? "—";
    }
}

function citizenEscape(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}

function citizenFormatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? String(value)
        : date.toLocaleString("kk-KZ");
}

function citizenStatusLabel(status) {
    return {
        new: "Жаңа",
        active: "Орындалуда",
        success: "Аяқталды",
        cancelled: "Бас тартылды"
    }[status] || status;
}

function citizenShowMessage(message, isError = false) {
    const element =
        citizenElement("citizenNotification");

    if (element) {
        element.textContent = message;
        element.style.display = "block";
        element.style.color = isError
            ? "#ff8c95"
            : "#63d8a2";
    } else {
        alert(message);
    }
}

function citizenGetItems(result) {
    if (Array.isArray(result)) return result;

    return Array.isArray(result?.items)
        ? result.items
        : [];
}


// ==========================================
// БӨЛІМДЕРДІ АУЫСТЫРУ
// ==========================================

function showCitizenSection(sectionId, button = null) {
    document.querySelectorAll(".citizen-section")
        .forEach(section => {
            section.classList.remove("active");
            section.style.display = "none";
        });

    const selected = citizenElement(sectionId);

    if (!selected) return;

    selected.classList.add("active");
    selected.style.display = "block";

    document.querySelectorAll(
        ".citizen-sidebar button, .sidebar-menu button"
    ).forEach(item => item.classList.remove("active"));

    if (button) {
        button.classList.add("active");
    }

    if (sectionId.toLowerCase().includes("map")) {
        citizenInitializeMap();

        setTimeout(() => {
            citizenMap?.invalidateSize();
        }, 150);
    }

    if (sectionId.toLowerCase().includes("chat")) {
        citizenLoadMessages();
    }
}


// ==========================================
// АЗАМАТ СТАТИСТИКАСЫ
// ==========================================

async function citizenLoadDashboard() {
    try {
        const data = await apiRequest(
            "/citizen/dashboard"
        );

        const values = {
            citizenTotalIncidents:
                data.total_requests ?? data.total ?? 0,

            citizenNewIncidents:
                data.new_requests ?? data.new ?? 0,

            citizenActiveIncidents:
                data.active_requests ?? data.active ?? 0,

            citizenCompletedIncidents:
                data.completed_requests ??
                data.completed ??
                data.success ??
                0
        };

        for (const [id, value] of Object.entries(values)) {
            citizenSetText(id, value);
        }

    } catch (error) {
        console.error("Статистика қатесі:", error);
    }
}


// ==========================================
// ӨТІНІШ ЖІБЕРУ
// ==========================================


async function citizenSubmitIncident(event) {
    event?.preventDefault();

    const form = document.getElementById("incidentForm");
    if (!form) {
        alert("Өтініш формасы табылмады");
        return;
    }

    const value = id =>
        document.getElementById(id)?.value.trim() || "";

    const title = value("incidentTitle");
    const type = value("incidentType");
    const address = value("incidentAddress");
    const description = value("incidentDescription");

    if (!title || !type || !address || !description) {
        alert("Барлық міндетті өрістерді толтырыңыз");
        return;
    }

    const formData = new FormData();

    formData.append("title", title);
    formData.append("type", type);
    formData.append("address", address);
    formData.append("description", description);

    if (citizenLocation?.latitude != null) {
        formData.append("latitude", citizenLocation.latitude);
    }

    if (citizenLocation?.longitude != null) {
        formData.append("longitude", citizenLocation.longitude);
    }

    const files = document.getElementById("incidentFiles")?.files;

    if (files) {
        for (const file of files) {
            formData.append("files", file);
        }
    }

    const button = form.querySelector('button[type="submit"]');

    if (button) button.disabled = true;

    try {
        const response = await fetch("/api/citizen/incidents", {
            method: "POST",
            credentials: "same-origin",
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                typeof data.detail === "string"
                    ? data.detail
                    : `HTTP ${response.status}`
            );
        }

        alert(
            "Өтініш сәтті жіберілді! №" +
            (data.incident_id || data.id)
        );

        form.reset();

        if (typeof citizenLoadDashboard === "function") {
            citizenLoadDashboard().catch(console.error);
        }

        if (typeof citizenLoadIncidents === "function") {
            citizenLoadIncidents().catch(console.error);
        }

    } catch (error) {
        console.error("Өтініш жіберу қатесі:", error);
citizenShowMessage("Қате: " + error.message, true);
    } finally {
        if (button) button.disabled = false;
    }
}



// ==========================================
// МЕНІҢ ӨТІНІШТЕРІМ
// ==========================================

async function citizenLoadIncidents() {
    try {
        const result = await apiRequest(
            "/citizen/incidents?limit=100"
        );

        citizenIncidents = citizenGetItems(result);

        const container =
            citizenElement("citizenIncidentsList") ||
            citizenElement("myIncidentsList");

        if (!container) return;

        container.replaceChildren();

        if (citizenIncidents.length === 0) {
            container.textContent =
                "Әзірге өтініштер жоқ.";
            return;
        }

        citizenIncidents.forEach(incident => {
            const card = document.createElement("div");

            card.className = "citizen-incident-card";

            card.style.cssText = `
                padding: 18px;
                margin-bottom: 12px;
                border-radius: 12px;
                background: #17354e;
                color: white;
            `;

            const title = document.createElement("h3");
            title.textContent =
                `№${incident.id} — ${incident.title}`;

            const address = document.createElement("p");
            address.textContent =
                `📍 ${incident.address}`;

            const status = document.createElement("p");
            status.textContent =
                `Мәртебе: ${citizenStatusLabel(incident.status)}`;

            const date = document.createElement("p");
            date.textContent =
                citizenFormatDate(incident.created_at);

            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Толық ақпарат";
            button.className = "btn btn-primary";

            button.addEventListener("click", () => {
                citizenOpenIncident(incident.id);
            });

            card.append(
                title,
                address,
                status,
                date,
                button
            );

            container.appendChild(card);
        });

    } catch (error) {
        citizenShowMessage(
            "Өтініштерді жүктеу қатесі: " +
            error.message,
            true
        );
    }
}


// ==========================================
// ӨТІНІШТІҢ ТОЛЫҚ АҚПАРАТЫ
// ==========================================

async function citizenOpenIncident(incidentId) {
    try {
        const incident = await apiRequest(
            `/citizen/incidents/${incidentId}`
        );

        citizenSelectedIncidentId = incident.id;

        const container =
            citizenElement("citizenIncidentDetails");

        if (container) {
            container.replaceChildren();

            const heading = document.createElement("h3");
            heading.textContent =
                `№${incident.id} — ${incident.title}`;

            const description = document.createElement("p");
            description.textContent = incident.description;

            const address = document.createElement("p");
            address.textContent =
                `Мекенжай: ${incident.address}`;

            const status = document.createElement("p");
            status.textContent =
                `Мәртебе: ${citizenStatusLabel(incident.status)}`;

            container.append(
                heading,
                description,
                address,
                status
            );

            if (incident.files?.length) {
                const filesTitle =
                    document.createElement("h4");

                filesTitle.textContent =
                    "Тіркелген файлдар";

                container.appendChild(filesTitle);

                incident.files.forEach(file => {
                    const link =
                        document.createElement("a");

                    link.href =
                        `/api/citizen/files/${file.id}`;

                    link.textContent =
                        `📎 ${file.filename}`;

                    link.target = "_blank";
                    link.rel = "noopener noreferrer";

                    link.style.cssText = `
                        display: block;
                        color: #72c8ff;
                        margin: 8px 0;
                    `;

                    container.appendChild(link);
                });
            }
        }

        await citizenLoadMessages();

    } catch (error) {
        citizenShowMessage(
            error.message,
            true
        );
    }
}


// ==========================================
// LEAFLET КАРТАСЫ
// ==========================================

function citizenInitializeMap() {
    if (citizenMap) {
        citizenMap.invalidateSize();
        return;
    }

    const mapElement =
        citizenElement("citizenMap") ||
        citizenElement("incidentMap");

    if (!mapElement || typeof L === "undefined") {
        return;
    }

    citizenMap = L.map(mapElement).setView(
        [43.238949, 76.889709],
        11
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "© OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(citizenMap);

    citizenMap.on("click", event => {
        citizenSetLocation(
            event.latlng.lat,
            event.latlng.lng
        );
    });
}

function citizenSetLocation(lat, lng) {
    citizenLocation = { lat, lng };

    if (!citizenMap) return;

    if (citizenMarker) {
        citizenMarker.setLatLng([lat, lng]);
    } else {
        citizenMarker = L.marker(
            [lat, lng]
        ).addTo(citizenMap);
    }

    citizenMap.setView([lat, lng], 15);

    citizenSetText(
        "citizenCoordinates",
        `${lat.toFixed(6)}, ${lng.toFixed(6)}`
    );
}

function citizenGetMyLocation() {
    if (!navigator.geolocation) {
        citizenShowMessage(
            "Геолокация қолжетімсіз",
            true
        );
        return;
    }

    navigator.geolocation.getCurrentPosition(
        position => {
            citizenInitializeMap();

            citizenSetLocation(
                position.coords.latitude,
                position.coords.longitude
            );

            citizenShowMessage(
                "Орналасқан жер анықталды"
            );
        },
        error => {
            citizenShowMessage(
                "Геолокация қатесі: " +
                error.message,
                true
            );
        },
        {
            enableHighAccuracy: true,
            timeout: 15000
        }
    );
}


// ==========================================
// WEBSOCKET ЧАТ
// ==========================================

function citizenConnectSocket() {
    if (
        citizenSocket &&
        (
            citizenSocket.readyState === WebSocket.OPEN ||
            citizenSocket.readyState === WebSocket.CONNECTING
        )
    ) {
        return;
    }

    const protocol =
        location.protocol === "https:"
            ? "wss:"
            : "ws:";

    citizenSocket = new WebSocket(
        `${protocol}//${location.host}/ws/chat`
    );

    citizenSocket.onopen = () => {
        citizenSetText(
            "citizenChatStatus",
            "🟢 Байланыс орнатылды"
        );
    };

    citizenSocket.onmessage = event => {
        let data;

        try {
            data = JSON.parse(event.data);
        } catch {
            return;
        }

        if (data.type === "chat") {
            if (
                Number(data.incident_id) ===
                Number(citizenSelectedIncidentId)
            ) {
                citizenAddMessage(
                    data.message || data
                );
            }
        }

        if (data.type === "error") {
            console.warn(
                "WebSocket:",
                data.message
            );
        }

        if (data.type === "call_signal") {
            // Қоңырауды өңдеу WebRTC
            // модуліне қосылады.
            if (
                typeof window.citizenHandleCallSignal ===
                "function"
            ) {
                window.citizenHandleCallSignal(data);
            }
        }
    };

    citizenSocket.onclose = () => {
        citizenSetText(
            "citizenChatStatus",
            "🔴 Байланыс үзілді"
        );

        clearTimeout(citizenReconnectTimer);

        citizenReconnectTimer = setTimeout(
            citizenConnectSocket,
            3000
        );
    };

    citizenSocket.onerror = error => {
        console.error(
            "WebSocket қатесі:",
            error
        );
    };
}


// ==========================================
// ЧАТ ХАБАРЛАМАЛАРЫН КӨРСЕТУ
// ==========================================

function citizenAddMessage(message) {
    const container =
        citizenElement("citizenChatMessages");

    if (!container) return;

    const element = document.createElement("div");

    const isMine =
        Number(message.sender_id) ===
        Number(citizenUser?.id);

    element.className = isMine
        ? "message sent"
        : "message received";

    element.style.cssText = `
        padding: 12px;
        margin: 9px 0;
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
        : (message.sender_name || "Оператор");

    const text = document.createElement("p");
    text.textContent = message.text || "";

    element.append(sender, text);
    container.appendChild(element);

    container.scrollTop =
        container.scrollHeight;
}


// ==========================================
// ЧАТ ТАРИХЫН ЖҮКТЕУ
// ==========================================

async function citizenLoadMessages() {
    if (!citizenSelectedIncidentId) return;

    const container =
        citizenElement("citizenChatMessages");

    try {
        const result = await apiRequest(
            `/chat/messages?incident_id=${citizenSelectedIncidentId}`
        );

        if (container) {
            container.replaceChildren();
        }

        citizenGetItems(result).forEach(
            citizenAddMessage
        );

    } catch (error) {
        console.error(
            "Чат тарихы қатесі:",
            error
        );
    }
}


// ==========================================
// ХАБАРЛАМА ЖІБЕРУ
// ==========================================

async function citizenSendMessage() {
    const input =
        citizenElement("citizenMessageInput");

    const text = input?.value.trim();

    if (!text) return;

    if (!citizenSelectedIncidentId) {
        citizenShowMessage(
            "Алдымен өтінішті таңдаңыз",
            true
        );
        return;
    }

    try {
        if (
            citizenSocket?.readyState ===
            WebSocket.OPEN
        ) {
            citizenSocket.send(
                JSON.stringify({
                    type: "chat",
                    incident_id:
                        citizenSelectedIncidentId,
                    text
                })
            );
        } else {
            // WebSocket өшіп тұрса,
            // REST API арқылы жібереміз.
            await apiRequest("/chat/messages", {
                method: "POST",
                body: {
                    incident_id:
                        citizenSelectedIncidentId,
                    text
                }
            });

            await citizenLoadMessages();
        }

        input.value = "";

    } catch (error) {
        citizenShowMessage(
            error.message,
            true
        );
    }
}


// ==========================================
// ҚЫЗМЕТТІ БАҒАЛАУ
// ==========================================

async function citizenSubmitRating(
    score,
    comment = ""
) {
    try {
        const result = await apiRequest(
            "/citizen/ratings",
            {
                method: "POST",
                body: {
                    score: Number(score),
                    comment,
                    incident_id:
                        citizenSelectedIncidentId
                }
            }
        );

        citizenShowMessage(
            result.message ||
            "Бағалауыңыз сақталды"
        );

    } catch (error) {
        citizenShowMessage(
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
        citizenUser = await checkAuth(["citizen"]);

        if (!citizenUser) return;

        citizenSetText(
            "citizenName",
            citizenUser.full_name
        );

        citizenSetText(
            "citizenProfileName",
            citizenUser.full_name
        );

        citizenSetText(
            "citizenProfileEmail",
            citizenUser.email
        );

        const incidentForm =
            citizenElement("incidentForm") ||
            citizenElement("citizenIncidentForm");

        if (incidentForm) {
            incidentForm.addEventListener(
                "submit",
                citizenSubmitIncident
            );
        }

        const messageInput =
            citizenElement("citizenMessageInput");

        if (messageInput) {
            messageInput.addEventListener(
                "keydown",
                event => {
                    if (event.key === "Enter") {
                        event.preventDefault();
                        citizenSendMessage();
                    }
                }
            );
        }

        await Promise.all([
            citizenLoadDashboard(),
            citizenLoadIncidents()
        ]);

        citizenConnectSocket();
        citizenInitializeMap();
    }
);


// ==========================================
// ГЛОБАЛ ФУНКЦИЯЛАР
// ==========================================

window.showCitizenSection =
    showCitizenSection;

window.citizenLoadDashboard =
    citizenLoadDashboard;

window.citizenLoadIncidents =
    citizenLoadIncidents;

window.citizenOpenIncident =
    citizenOpenIncident;

window.citizenSubmitIncident =
    citizenSubmitIncident;

window.citizenInitializeMap =
    citizenInitializeMap;

window.citizenGetMyLocation =
    citizenGetMyLocation;

window.citizenSendMessage =
    citizenSendMessage;

window.citizenSubmitRating =
    citizenSubmitRating;

/* ==========================================
   QAMQOR 2.0 — HTML / JS СӘЙКЕСТЕНДІРУ
   citizen.js файлының соңына қосылады
========================================== */

// 1. Статистика ID-лерін сәйкестендіру

const originalCitizenDashboard = citizenLoadDashboard;

window.citizenLoadDashboard = async function () {
    await originalCitizenDashboard();

    const data = await apiRequest("/citizen/dashboard");

    const fields = {
        totalRequests: data.total_requests ?? data.total ?? 0,
        newRequests: data.new_requests ?? data.new ?? 0,
        activeRequests: data.active_requests ?? data.active ?? 0,
        completedRequests:
            data.completed_requests ??
            data.completed ??
            data.success ?? 0
    };

    Object.entries(fields).forEach(([id, value]) => {
        citizenSetText(id, value);
    });
};


// 2. Өтініштерді HTML кестесінде көрсету

window.loadMyRequests = async function () {
    const tbody = document.getElementById("requestsTableBody");
    if (!tbody) return;

    try {
        const result = await apiRequest(
            "/citizen/incidents?page=1&limit=100"
        );

        const items = citizenGetItems(result);
        citizenIncidents = items;

        tbody.replaceChildren();

        if (!items.length) {
            const tr = document.createElement("tr");
            const td = document.createElement("td");

            td.colSpan = 6;
            td.textContent = "Әзірге өтініштер жоқ.";

            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        items.forEach(incident => {
            const tr = document.createElement("tr");

            const values = [
                incident.id,
                incident.title,
                incident.type,
                incident.address,
                citizenStatusLabel(incident.status),
                citizenFormatDate(incident.created_at)
            ];

            values.forEach(value => {
                const td = document.createElement("td");
                td.textContent = value ?? "—";
                tr.appendChild(td);
            });

            tr.style.cursor = "pointer";
            tr.title = "Өтінішті таңдау";

            tr.addEventListener("click", async () => {
                citizenSelectedIncidentId = incident.id;

                await citizenOpenIncident(incident.id);

                citizenShowMessage(
                    `№${incident.id} өтініші таңдалды. Енді операторға хабарлама жаза аласыз.`
                );
            });

            tbody.appendChild(tr);
        });

    } catch (error) {
        citizenShowMessage(error.message, true);
    }
};


// 3. Бөлімдерді ауыстырғанда деректерді жаңарту

const originalShowCitizenSection = showCitizenSection;

window.showCitizenSection = function (sectionId, button = null) {
    originalShowCitizenSection(sectionId, button);

    if (sectionId === "dashboard") {
        window.citizenLoadDashboard().catch(console.error);
    }

    if (sectionId === "requests") {
        window.loadMyRequests();
    }

    if (sectionId === "chat") {
        if (!citizenSelectedIncidentId) {
            citizenSetText(
                "chatConnectionStatus",
                "Хабарлама жазу үшін «Менің өтініштерім» бөлімінен өтініш таңдаңыз."
            );
        } else {
            citizenLoadMessages();
        }
    }
};


// 4. Карта және чат функциялары

window.getMyLocation = citizenGetMyLocation;
window.sendCitizenMessage = citizenSendMessage;


// 5. Камера және фото

let citizenCameraStream = null;
let citizenCapturedFiles = [];
let citizenAudioRecorder = null;
let citizenAudioChunks = [];

window.openCamera = async function () {
    try {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("Камера қолжетімсіз");
        }

        citizenCameraStream =
            await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false
            });

        const preview = document.getElementById("cameraPreview");

        if (preview) {
            preview.srcObject = citizenCameraStream;
            await preview.play();
        }

        citizenSetText("mediaStatus", "Камера қосылды");

    } catch (error) {
        citizenShowMessage(
            "Камера ашылмады: " + error.message,
            true
        );
    }
};

window.takePhoto = async function () {
    const video = document.getElementById("cameraPreview");
    const canvas = document.getElementById("photoCanvas");

    if (!video || !canvas || !citizenCameraStream) {
        citizenShowMessage("Алдымен камераны ашыңыз", true);
        return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    if (!canvas.width || !canvas.height) {
        citizenShowMessage("Камера әлі дайын емес", true);
        return;
    }

    canvas.getContext("2d").drawImage(
        video, 0, 0, canvas.width, canvas.height
    );

    canvas.toBlob(blob => {
        if (!blob) return;

        const file = new File(
            [blob],
            `qamqor_photo_${Date.now()}.jpg`,
            { type: "image/jpeg" }
        );

        citizenCapturedFiles.push(file);

        const preview = document.getElementById("mediaPreview");

        if (preview) {
            const image = document.createElement("img");
            const url = URL.createObjectURL(blob);

            image.src = url;
            image.alt = "Түсірілген фото";
            image.style.cssText =
                "width:160px;max-width:100%;border-radius:10px;margin:8px;";

            image.onload = () => URL.revokeObjectURL(url);
            preview.appendChild(image);
        }

        citizenSetText("mediaStatus", "Фото түсірілді");

    }, "image/jpeg", 0.9);
};


// 6. Аудио жазу

window.startAudioRecording = async function () {
    try {
        if (!window.MediaRecorder) {
            throw new Error("Браузер аудио жазуды қолдамайды");
        }

        const stream =
            await navigator.mediaDevices.getUserMedia({
                audio: true
            });

        citizenAudioChunks = [];
        citizenAudioRecorder = new MediaRecorder(stream);

        citizenAudioRecorder.ondataavailable = event => {
            if (event.data.size > 0) {
                citizenAudioChunks.push(event.data);
            }
        };

        citizenAudioRecorder.onstop = () => {
            const blob = new Blob(citizenAudioChunks, {
                type: citizenAudioRecorder.mimeType
            });

            const file = new File(
                [blob],
                `qamqor_audio_${Date.now()}.webm`,
                { type: blob.type || "audio/webm" }
            );

            citizenCapturedFiles.push(file);

            stream.getTracks().forEach(track => track.stop());

            citizenSetText(
                "mediaStatus",
                "Аудио жазылды"
            );
        };

        citizenAudioRecorder.start();

        citizenSetText(
            "mediaStatus",
            "🔴 Аудио жазылып жатыр..."
        );

    } catch (error) {
        citizenShowMessage(error.message, true);
    }
};

window.stopAudioRecording = function () {
    if (
        citizenAudioRecorder &&
        citizenAudioRecorder.state === "recording"
    ) {
        citizenAudioRecorder.stop();
    }
};


// 7. Бағалау

let citizenRatingScore = 0;

window.setRating = function (score) {
    citizenRatingScore = score;

    document.querySelectorAll(".rating-stars button")
        .forEach((button, index) => {
            button.style.opacity =
                index < score ? "1" : "0.35";
        });
};

window.submitRating = async function () {
    if (!citizenSelectedIncidentId) {
        citizenShowMessage(
            "Алдымен аяқталған өтінішті таңдаңыз",
            true
        );
        return;
    }

    if (!citizenRatingScore) {
        citizenShowMessage(
            "1-ден 5-ке дейін баға таңдаңыз",
            true
        );
        return;
    }

    const comment =
        document.getElementById("ratingComment")?.value || "";

    await citizenSubmitRating(citizenRatingScore, comment);
};


// 8. Бет жүктелгеннен кейін статистика мен кестені жаңарту

document.addEventListener("DOMContentLoaded", () => {
    window.citizenLoadDashboard().catch(console.error);
    window.loadMyRequests().catch(console.error);
});
// Қате API сұранысын анықтау
const originalFetch = window.fetch;

window.fetch = async function (...args) {
    console.log("API сұранысы:", args[0]);
    console.trace("Сұранысты жіберген функция:");

    return originalFetch.apply(this, args);
};