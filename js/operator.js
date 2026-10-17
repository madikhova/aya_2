/* ============================================
   QAMQOR 2.0 — OPERATOR PANEL
   102 ОПЕРАТОРЫ
============================================ */

let operatorMap = null;
let operatorMapLayers = [];

let operatorSocket = null;

let operatorSelectedIncident = null;
let operatorSelectedCitizen = null;

let operatorPage = 1;

let operatorPeerConnection = null;
let operatorLocalStream = null;

let operatorIncomingOffer = null;
let operatorCallId = null;
let operatorCallCitizenId = null;

let operatorIncidentChart = null;
let operatorTypesChart = null;

let operatorChatsCache = [];

const OPERATOR_ICE_SERVERS = {
    iceServers: [
        {
            urls: "stun:stun.l.google.com:19302"
        }
    ]
};


/* ============================================
   INITIALIZATION
============================================ */

document.addEventListener(
    "DOMContentLoaded",
    async () => {

        const user = await checkAuth(["operator"]);

        if (!user) return;

        setOperatorText(
            "operatorName",
            user.full_name || "Оператор"
        );

        const dispatchForm =
            document.getElementById("dispatchForm");

        if (dispatchForm) {

            dispatchForm.addEventListener(
                "submit",
                operatorSubmitDispatch
            );
        }

        const messageInput =
            document.getElementById(
                "operatorMessageInput"
            );

        if (messageInput) {

            messageInput.addEventListener(
                "keydown",
                event => {

                    if (event.key === "Enter") {
                        operatorSendMessage();
                    }
                }
            );
        }

        await Promise.allSettled([
            operatorLoadDashboard(),
            operatorLoadIncidents(),
            operatorLoadPatrols(),
            operatorLoadChats()
        ]);

        operatorConnectSocket();
    }
);


/* ============================================
   HELPERS
============================================ */

function setOperatorText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value ?? "";
    }
}

function operatorCreateElement(
    tag,
    text = "",
    className = ""
) {

    const element =
        document.createElement(tag);

    element.textContent = String(text ?? "");

    if (className) {
        element.className = className;
    }

    return element;
}

function operatorFormatDate(value) {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString("kk-KZ");
}

function operatorStatusText(status) {

    const statuses = {
        new: "🆕 Жаңа",
        active: "🚔 Орындалуда",
        success: "✅ Аяқталған"
    };

    return statuses[status] || status || "—";
}

function operatorError(error) {

    console.error("QAMQOR Operator:", error);

    alert(
        error?.message ||
        "Сұранысты орындау мүмкін болмады"
    );
}

function operatorSocketSend(data) {

    if (
        !operatorSocket ||
        operatorSocket.readyState !== WebSocket.OPEN
    ) {
        return false;
    }

    operatorSocket.send(
        JSON.stringify(data)
    );

    return true;
}


/* ============================================
   SECTION NAVIGATION
============================================ */

function showOperatorSection(
    sectionId,
    button = null
) {

    document.querySelectorAll(
        ".operator-section"
    ).forEach(section => {

        section.classList.remove("active");
    });

    const target =
        document.getElementById(sectionId);

    if (!target) return;

    target.classList.add("active");

    document.querySelectorAll(
        ".sidebar-menu button"
    ).forEach(item => {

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

            return click.includes(
                `'${sectionId}'`
            );
        });

        matchingButton?.classList.add("active");
    }

    switch (sectionId) {

        case "dashboard":
            operatorLoadDashboard();
            break;

        case "incidents":
            operatorLoadIncidents();
            break;

        case "operatorChat":
            operatorLoadChats();
            break;

        case "operatorCalls":
            break;

        case "dispatch":
            operatorLoadPatrols();
            operatorLoadDispatchIncidents();
            break;

        case "operatorMap":

            setTimeout(() => {

                operatorInitializeMap();

                operatorMap.invalidateSize();

                operatorRefreshMap();

            }, 150);

            break;

        case "history":
            operatorLoadHistory();
            break;

        case "statistics":
            operatorLoadStatistics();
            break;
    }
}


/* ============================================
   DASHBOARD
============================================ */

async function operatorLoadDashboard() {

    try {

        const data = await apiRequest(
            "/operator/dashboard"
        );

        setOperatorText(
            "operatorTotal",
            data.total || 0
        );

        setOperatorText(
            "operatorNew",
            data.new || 0
        );

        setOperatorText(
            "operatorActive",
            data.active || 0
        );

        setOperatorText(
            "operatorCompleted",
            data.completed || 0
        );

        setOperatorText(
            "newCallBadge",
            data.new || 0
        );

        setOperatorText(
            "operatorNotifications",
            data.new || 0
        );

        operatorRenderLatestIncidents(
            data.latest_incidents || []
        );

    } catch (error) {

        console.error(
            "Dashboard жүктелмеді:",
            error
        );
    }
}

function operatorRenderLatestIncidents(items) {

    const container =
        document.getElementById(
            "latestIncidents"
        );

    if (!container) return;

    container.replaceChildren();

    if (!items.length) {

        container.appendChild(
            operatorCreateElement(
                "p",
                "Жаңа шақыртулар жоқ"
            )
        );

        return;
    }

    items.forEach(item => {

        const button =
            document.createElement("button");

        button.type = "button";

        button.className = "chat-user";

        button.textContent =
            `🚨 #${item.id} — ${item.title}`;

        button.onclick = async () => {

            showOperatorSection("incidents");

            await operatorViewIncident(
                item.id
            );
        };

        container.appendChild(button);
    });
}


/* ============================================
   INCIDENTS
============================================ */

async function operatorLoadIncidents() {

    const search =
        document.getElementById(
            "operatorSearch"
        )?.value || "";

    const status =
        document.getElementById(
            "operatorStatusFilter"
        )?.value || "";

    const sort =
        document.getElementById(
            "operatorSort"
        )?.value || "newest";

    const params = new URLSearchParams({
        page: operatorPage,
        limit: 10,
        search,
        status,
        sort
    });

    const table =
        document.getElementById(
            "operatorIncidentsTable"
        );

    if (!table) return;

    try {

        const data = await apiRequest(
            "/operator/incidents?" +
            params.toString()
        );

        table.replaceChildren();

        const items = data.items || [];

        if (!items.length) {

            const row =
                document.createElement("tr");

            const cell =
                document.createElement("td");

            cell.colSpan = 7;

            cell.textContent =
                "Шақыртулар табылмады";

            row.appendChild(cell);

            table.appendChild(row);

            return;
        }

        items.forEach(item => {

            const row =
                document.createElement("tr");

            const values = [
                item.id,
                item.title,
                item.citizen_name || "Азамат",
                item.address,
                operatorFormatDate(
                    item.created_at
                ),
                operatorStatusText(
                    item.status
                )
            ];

            values.forEach(value => {

                const cell =
                    document.createElement("td");

                cell.textContent =
                    String(value ?? "");

                row.appendChild(cell);
            });

            const actionCell =
                document.createElement("td");

            const button =
                operatorCreateElement(
                    "button",
                    "Қарау",
                    "btn btn-primary"
                );

            button.onclick = () => {
                operatorViewIncident(
                    item.id
                );
            };

            actionCell.appendChild(button);

            row.appendChild(actionCell);

            table.appendChild(row);
        });

        operatorRenderPagination(
            data.total || 0
        );

    } catch (error) {

        console.error(error);

        table.replaceChildren();

        const row =
            document.createElement("tr");

        const cell =
            document.createElement("td");

        cell.colSpan = 7;

        cell.textContent =
            "Деректерді жүктеу мүмкін болмады";

        row.appendChild(cell);

        table.appendChild(row);
    }
}

function operatorRenderPagination(total) {

    const container =
        document.getElementById(
            "operatorPagination"
        );

    if (!container) return;

    container.replaceChildren();

    const totalPages =
        Math.ceil(total / 10);

    for (
        let page = 1;
        page <= totalPages;
        page++
    ) {

        const button =
            operatorCreateElement(
                "button",
                page,
                "btn btn-outline"
            );

        button.style.marginRight = "8px";

        button.onclick = () => {

            operatorPage = page;

            operatorLoadIncidents();
        };

        container.appendChild(button);
    }
}


/* ============================================
   INCIDENT DETAILS
============================================ */

async function operatorViewIncident(id) {

    try {

        const item = await apiRequest(
            `/operator/incidents/${id}`
        );

        operatorSelectedIncident = item;

        const panel =
            document.getElementById(
                "incidentDetailsPanel"
            );

        const content =
            document.getElementById(
                "incidentDetailsContent"
            );

        content.replaceChildren();

        const fields = [
            ["ID", item.id],
            ["Тақырыбы", item.title],
            ["Түрі", item.type],
            [
                "Азамат",
                item.citizen_name || "Азамат"
            ],
            ["Мекенжай", item.address],
            ["Сипаттамасы", item.description],
            [
                "Күні",
                operatorFormatDate(
                    item.created_at
                )
            ],
            [
                "Мәртебесі",
                operatorStatusText(
                    item.status
                )
            ]
        ];

        fields.forEach(([label, value]) => {

            const paragraph =
                document.createElement("p");

            const strong =
                operatorCreateElement(
                    "strong",
                    label + ": "
                );

            const span =
                operatorCreateElement(
                    "span",
                    value || "—"
                );

            paragraph.append(
                strong,
                span
            );

            content.appendChild(paragraph);
        });

        panel.style.display = "block";

        panel.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });

    } catch (error) {

        operatorError(error);
    }
}


/* ============================================
   ACCEPT INCIDENT
============================================ */

async function operatorAcceptIncident() {

    if (!operatorSelectedIncident) {

        alert("Алдымен шақыртуды таңдаңыз!");

        return;
    }

    try {

        await apiRequest(
            `/operator/incidents/${operatorSelectedIncident.id}/accept`,
            {
                method: "POST"
            }
        );

        alert("✅ Шақырту қабылданды!");

        await Promise.allSettled([
            operatorLoadDashboard(),
            operatorLoadIncidents()
        ]);

        await operatorViewIncident(
            operatorSelectedIncident.id
        );

    } catch (error) {

        operatorError(error);
    }
}


/* ============================================
   PATROLS
============================================ */

async function operatorLoadPatrols() {

    try {

        const data = await apiRequest(
            "/operator/patrols"
        );

        const patrols =
            Array.isArray(data)
                ? data
                : data.items || [];

        operatorRenderPatrols(
            patrols
        );

        operatorFillPatrolSelect(
            patrols
        );

    } catch (error) {

        console.error(
            "Патрульдерді жүктеу қатесі:",
            error
        );
    }
}

function operatorRenderPatrols(patrols) {

    const containers = [
        document.getElementById(
            "patrolStatusList"
        ),
        document.getElementById(
            "availablePatrols"
        )
    ];

    containers.forEach(container => {

        if (!container) return;

        container.replaceChildren();

        if (!patrols.length) {

            container.appendChild(
                operatorCreateElement(
                    "p",
                    "Патрульдер табылмады"
                )
            );

            return;
        }

        patrols.forEach(patrol => {

            const card =
                document.createElement("div");

            card.style.cssText = `
                padding:15px;
                margin-bottom:10px;
                background:#142b48;
                border-radius:10px;
            `;

            const name =
                operatorCreateElement(
                    "strong",
                    "🚔 " + (
                        patrol.name ||
                        `Патруль #${patrol.id}`
                    )
                );

            const status =
                operatorCreateElement(
                    "p",
                    "Мәртебесі: " +
                    (patrol.status || "Белгісіз")
                );

            status.style.marginTop = "8px";

            card.append(name, status);

            container.appendChild(card);
        });
    });
}

function operatorFillPatrolSelect(patrols) {

    const select =
        document.getElementById(
            "dispatchPatrol"
        );

    if (!select) return;

    select.replaceChildren();

    select.appendChild(
        new Option(
            "Патрульді таңдаңыз",
            ""
        )
    );

    patrols.forEach(patrol => {

        select.appendChild(
            new Option(
                patrol.name ||
                `Патруль #${patrol.id}`,
                patrol.id
            )
        );
    });
}


/* ============================================
   DISPATCH INCIDENT OPTIONS
============================================ */

async function operatorLoadDispatchIncidents() {

    const select =
        document.getElementById(
            "dispatchIncident"
        );

    if (!select) return;

    try {

        const data = await apiRequest(
            "/operator/incidents?limit=100&status=active"
        );

        select.replaceChildren();

        select.appendChild(
            new Option(
                "Шақыртуды таңдаңыз",
                ""
            )
        );

        (data.items || []).forEach(item => {

            select.appendChild(
                new Option(
                    `#${item.id} — ${item.title}`,
                    item.id
                )
            );
        });

        if (operatorSelectedIncident) {

            const selectedId =
                String(
                    operatorSelectedIncident.id
                );

            const optionExists = [
                ...select.options
            ].some(option => {

                return option.value === selectedId;
            });

            if (optionExists) {
                select.value = selectedId;
            }
        }

    } catch (error) {

        console.error(error);
    }
}


/* ============================================
   SEND DISPATCH
============================================ */

async function operatorSubmitDispatch(event) {

    event.preventDefault();

    const incidentId =
        document.getElementById(
            "dispatchIncident"
        ).value;

    const patrolId =
        document.getElementById(
            "dispatchPatrol"
        ).value;

    const priority =
        document.getElementById(
            "dispatchPriority"
        ).value;

    const description =
        document.getElementById(
            "dispatchDescription"
        ).value.trim();

    if (
        !incidentId ||
        !patrolId ||
        !description
    ) {

        alert(
            "Барлық міндетті жолдарды толтырыңыз!"
        );

        return;
    }

    try {

        await apiRequest(
            "/operator/dispatch",
            {
                method: "POST",

                body: JSON.stringify({
                    incident_id: Number(incidentId),
                    patrol_id: Number(patrolId),
                    priority,
                    description
                })
            }
        );

        alert(
            "🚔 Тапсырма патрульге жіберілді!"
        );

        document.getElementById(
            "dispatchForm"
        ).reset();

        await Promise.allSettled([
            operatorLoadPatrols(),
            operatorLoadDashboard(),
            operatorLoadDispatchIncidents()
        ]);

    } catch (error) {

        operatorError(error);
    }
}


/* ============================================
   CHAT LIST
============================================ */

async function operatorLoadChats() {

    try {

        const data = await apiRequest(
            "/operator/chats"
        );

        operatorChatsCache =
            Array.isArray(data)
                ? data
                : data.items || [];

        operatorRenderChats(
            operatorChatsCache
        );

    } catch (error) {

        console.error(
            "Чаттарды жүктеу қатесі:",
            error
        );
    }
}

function operatorRenderChats(chats) {

    const container =
        document.getElementById(
            "operatorChatUsers"
        );

    if (!container) return;

    container.replaceChildren();

    if (!chats.length) {

        container.appendChild(
            operatorCreateElement(
                "p",
                "Белсенді чаттар жоқ"
            )
        );

        return;
    }

    chats.forEach(chat => {

        const citizenId =
            chat.citizen_id ?? chat.id;

        const name =
            chat.citizen_name ||
            chat.full_name ||
            `Азамат #${citizenId}`;

        const button =
            operatorCreateElement(
                "button",
                "👤 " + name,
                "chat-user"
            );

        button.onclick = () => {

            operatorSelectCitizen(
                citizenId,
                name
            );
        };

        container.appendChild(button);
    });
}

function operatorFilterChats() {

    const search =
        document.getElementById(
            "operatorChatSearch"
        )?.value.toLowerCase() || "";

    const filtered =
        operatorChatsCache.filter(chat => {

            const name = (
                chat.citizen_name ||
                chat.full_name ||
                ""
            ).toLowerCase();

            return name.includes(search);
        });

    operatorRenderChats(filtered);
}


/* ============================================
   SELECT CITIZEN CHAT
============================================ */

async function operatorSelectCitizen(
    citizenId,
    citizenName
) {

    operatorSelectedCitizen = citizenId;

    setOperatorText(
        "selectedCitizenName",
        citizenName
    );

    const container =
        document.getElementById(
            "operatorChatMessages"
        );

    container.replaceChildren();

    try {

        const data = await apiRequest(
            `/operator/chats/${citizenId}/messages`
        );

        const messages =
            Array.isArray(data)
                ? data
                : data.items || [];

        messages.forEach(message => {

            operatorAddChatMessage(
                message.text,
                message.sender === "operator"
            );
        });

    } catch (error) {

        console.error(error);
    }
}


/* ============================================
   SEND CHAT MESSAGE
============================================ */

function operatorSendMessage() {

    const input =
        document.getElementById(
            "operatorMessageInput"
        );

    if (!input) return;

    const text = input.value.trim();

    if (!text) return;

    if (!operatorSelectedCitizen) {

        alert("Алдымен азаматты таңдаңыз!");

        return;
    }

    const sent = operatorSocketSend({
        type: "chat",
        recipient_id: operatorSelectedCitizen,
        text
    });

    if (!sent) {

        alert(
            "Чат серверімен байланыс жоқ!"
        );

        return;
    }

    operatorAddChatMessage(
        text,
        true
    );

    input.value = "";
}

function operatorAddChatMessage(
    text,
    isMine = false
) {

    const container =
        document.getElementById(
            "operatorChatMessages"
        );

    if (!container) return;

    const message =
        operatorCreateElement(
            "div",
            text,
            "message " +
            (isMine ? "sent" : "received")
        );

    container.appendChild(message);

    container.scrollTop =
        container.scrollHeight;
}


/* ============================================
   WEBSOCKET CONNECTION
============================================ */

function operatorConnectSocket() {

    const protocol =
        location.protocol === "https:"
            ? "wss:"
            : "ws:";

    const socketUrl =
        `${protocol}//${location.host}/ws/chat`;

    operatorSocket =
        new WebSocket(socketUrl);

    operatorSocket.onopen = () => {

        setOperatorText(
            "operatorConnectionStatus",
            "🟢 Онлайн"
        );
    };

    operatorSocket.onmessage = async event => {

        try {

            const message =
                JSON.parse(event.data);

            if (message.type === "chat") {

                operatorHandleChatMessage(
                    message
                );
            }

            if (message.type === "call_signal") {

                await operatorHandleCallSignal(
                    message
                );
            }

            if (
                message.type === "new_incident" ||
                message.type === "incident_updated"
            ) {

                await Promise.allSettled([
                    operatorLoadDashboard(),
                    operatorLoadIncidents()
                ]);
            }

        } catch (error) {

            console.error(
                "WebSocket хабарлама қатесі:",
                error
            );
        }
    };

    operatorSocket.onclose = () => {

        setOperatorText(
            "operatorConnectionStatus",
            "🔴 Офлайн"
        );
    };

    operatorSocket.onerror = error => {

        console.error(
            "WebSocket қатесі:",
            error
        );
    };
}

function operatorHandleChatMessage(message) {

    const senderId =
        message.sender_id;

    if (
        String(senderId) ===
        String(operatorSelectedCitizen)
    ) {

        operatorAddChatMessage(
            message.text,
            false
        );
    }

    operatorLoadChats();
}


/* ============================================
   CALL NAVIGATION
============================================ */

function operatorOpenCall() {

    showOperatorSection(
        "operatorCalls"
    );
}


/* ============================================
   INCOMING CALL
============================================ */

async function operatorHandleCallSignal(message) {

    if (message.signal === "offer") {

        operatorIncomingOffer =
            message.sdp;

        operatorCallId =
            message.call_id;

        operatorCallCitizenId =
            message.sender_id;

        setOperatorText(
            "incomingCallerName",
            message.sender_name ||
            "Азамат"
        );

        setOperatorText(
            "operatorCallStatus",
            "📞 Кіріс қоңырау..."
        );

        showOperatorSection(
            "operatorCalls"
        );

        return;
    }

    if (message.signal === "ice") {

        if (!operatorPeerConnection) return;

        try {

            await operatorPeerConnection
                .addIceCandidate(
                    new RTCIceCandidate(
                        message.candidate
                    )
                );

        } catch (error) {

            console.error(
                "ICE қатесі:",
                error
            );
        }
    }

    if (message.signal === "end") {

        operatorEndCall(false);
    }
}


/* ============================================
   ACCEPT CALL
============================================ */

async function operatorAcceptCall() {

    if (!operatorIncomingOffer) {

        alert("Кіріс қоңырау жоқ!");

        return;
    }

    try {

        const wantsVideo =
            operatorIncomingOffer.sdp
                ?.includes("m=video");

        operatorLocalStream =
            await navigator.mediaDevices
                .getUserMedia({
                    audio: true,
                    video: Boolean(wantsVideo)
                });

        const localVideo =
            document.getElementById(
                "operatorLocalVideo"
            );

        localVideo.srcObject =
            operatorLocalStream;

        operatorPeerConnection =
            new RTCPeerConnection(
                OPERATOR_ICE_SERVERS
            );

        operatorLocalStream
            .getTracks()
            .forEach(track => {

                operatorPeerConnection.addTrack(
                    track,
                    operatorLocalStream
                );
            });

        operatorPeerConnection.ontrack = event => {

            const remoteVideo =
                document.getElementById(
                    "operatorRemoteVideo"
                );

            remoteVideo.srcObject =
                event.streams[0];
        };

        operatorPeerConnection.onicecandidate = event => {

            if (!event.candidate) return;

            operatorSocketSend({
                type: "call_signal",
                recipient_id:
                    operatorCallCitizenId,
                call_id:
                    operatorCallId,
                signal: "ice",
                candidate:
                    event.candidate
            });
        };

        await operatorPeerConnection
            .setRemoteDescription(
                new RTCSessionDescription(
                    operatorIncomingOffer
                )
            );

        const answer =
            await operatorPeerConnection
                .createAnswer();

        await operatorPeerConnection
            .setLocalDescription(answer);

        operatorSocketSend({
            type: "call_signal",
            recipient_id:
                operatorCallCitizenId,
            call_id:
                operatorCallId,
            signal: "answer",
            sdp: answer
        });

        operatorIncomingOffer = null;

        setOperatorText(
            "operatorCallStatus",
            "🟢 Қоңырау қосылды"
        );

    } catch (error) {

        operatorError(error);

        operatorEndCall();
    }
}


/* ============================================
   REJECT CALL
============================================ */

function operatorRejectCall() {

    if (!operatorIncomingOffer) {

        alert("Кіріс қоңырау жоқ!");

        return;
    }

    operatorEndCall();
}


/* ============================================
   MICROPHONE / CAMERA
============================================ */

function operatorToggleMicrophone() {

    if (!operatorLocalStream) return;

    operatorLocalStream
        .getAudioTracks()
        .forEach(track => {

            track.enabled =
                !track.enabled;
        });
}

function operatorToggleCamera() {

    if (!operatorLocalStream) return;

    operatorLocalStream
        .getVideoTracks()
        .forEach(track => {

            track.enabled =
                !track.enabled;
        });
}


/* ============================================
   END CALL
============================================ */

function operatorEndCall(
    sendSignal = true
) {

    if (
        sendSignal &&
        operatorCallId &&
        operatorCallCitizenId
    ) {

        operatorSocketSend({
            type: "call_signal",
            recipient_id:
                operatorCallCitizenId,
            call_id:
                operatorCallId,
            signal: "end"
        });
    }

    if (operatorPeerConnection) {

        operatorPeerConnection.close();

        operatorPeerConnection = null;
    }

    if (operatorLocalStream) {

        operatorLocalStream
            .getTracks()
            .forEach(track => {

                track.stop();
            });

        operatorLocalStream = null;
    }

    const localVideo =
        document.getElementById(
            "operatorLocalVideo"
        );

    const remoteVideo =
        document.getElementById(
            "operatorRemoteVideo"
        );

    if (localVideo) {
        localVideo.srcObject = null;
    }

    if (remoteVideo) {
        remoteVideo.srcObject = null;
    }

    operatorIncomingOffer = null;
    operatorCallId = null;
    operatorCallCitizenId = null;

    setOperatorText(
        "operatorCallStatus",
        "🔴 Қоңырау аяқталды"
    );

    setOperatorText(
        "incomingCallerName",
        "Қоңырау жоқ"
    );
}


/* ============================================
   MAP INITIALIZATION
============================================ */

function operatorInitializeMap() {

    if (operatorMap) return;

    operatorMap = L.map(
        "operatorLeafletMap"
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
    ).addTo(operatorMap);
}


/* ============================================
   MAP INCIDENTS
============================================ */

async function operatorRefreshMap() {

    try {

        operatorInitializeMap();

        operatorMapLayers.forEach(layer => {

            operatorMap.removeLayer(layer);
        });

        operatorMapLayers = [];

        const data = await apiRequest(
            "/operator/map/incidents"
        );

        const incidents =
            Array.isArray(data)
                ? data
                : data.items || [];

        incidents.forEach(item => {

            const latitude =
                Number(item.latitude);

            const longitude =
                Number(item.longitude);

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                return;
            }

            const marker = L.marker([
                latitude,
                longitude
            ]).addTo(operatorMap);

            const popup =
                document.createElement("div");

            const title =
                operatorCreateElement(
                    "strong",
                    item.title || "Оқиға"
                );

            const address =
                operatorCreateElement(
                    "p",
                    item.address || ""
                );

            popup.append(
                title,
                address
            );

            marker.bindPopup(popup);

            operatorMapLayers.push(
                marker
            );
        });

    } catch (error) {

        console.error(
            "Карта қатесі:",
            error
        );
    }
}


/* ============================================
   PATROLS ON MAP
============================================ */

async function operatorShowPatrolsOnMap() {

    try {

        operatorInitializeMap();

        const data = await apiRequest(
            "/operator/map/patrols"
        );

        const patrols =
            Array.isArray(data)
                ? data
                : data.items || [];

        patrols.forEach(patrol => {

            const latitude =
                Number(patrol.latitude);

            const longitude =
                Number(patrol.longitude);

            if (
                !Number.isFinite(latitude) ||
                !Number.isFinite(longitude)
            ) {
                return;
            }

            const marker = L.marker([
                latitude,
                longitude
            ]).addTo(operatorMap);

            marker.bindPopup(
                "🚔 " +
                (
                    patrol.name ||
                    "Патруль"
                )
            );

            operatorMapLayers.push(
                marker
            );
        });

    } catch (error) {

        operatorError(error);
    }
}


/* ============================================
   HISTORY
============================================ */

async function operatorLoadHistory() {

    const search =
        document.getElementById(
            "historySearch"
        )?.value || "";

    const status =
        document.getElementById(
            "historyStatus"
        )?.value || "";

    const params = new URLSearchParams({
        search,
        status,
        limit: 100
    });

    const table =
        document.getElementById(
            "operatorHistoryTable"
        );

    if (!table) return;

    try {

        const data = await apiRequest(
            "/operator/history?" +
            params.toString()
        );

        const items =
            Array.isArray(data)
                ? data
                : data.items || [];

        table.replaceChildren();

        if (!items.length) {

            const row =
                document.createElement("tr");

            const cell =
                document.createElement("td");

            cell.colSpan = 5;

            cell.textContent =
                "Тарих бос";

            row.appendChild(cell);

            table.appendChild(row);

            return;
        }

        items.forEach(item => {

            const row =
                document.createElement("tr");

            [
                item.id,
                item.title,
                item.address,
                operatorFormatDate(
                    item.created_at
                ),
                operatorStatusText(
                    item.status
                )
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


/* ============================================
   STATISTICS
============================================ */

async function operatorLoadStatistics() {

    try {

        const data = await apiRequest(
            "/operator/statistics"
        );

        setOperatorText(
            "statsTotal",
            data.total || 0
        );

        setOperatorText(
            "statsNew",
            data.new || 0
        );

        setOperatorText(
            "statsActive",
            data.active || 0
        );

        setOperatorText(
            "statsCompleted",
            data.completed || 0
        );

        operatorRenderStatisticsCharts(
            data
        );

    } catch (error) {

        console.error(
            "Статистика қатесі:",
            error
        );
    }
}

function operatorRenderStatisticsCharts(data) {

    if (typeof Chart === "undefined") {
        return;
    }

    const incidentCanvas =
        document.getElementById(
            "incidentChart"
        );

    if (incidentCanvas) {

        if (operatorIncidentChart) {
            operatorIncidentChart.destroy();
        }

        operatorIncidentChart = new Chart(
            incidentCanvas,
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
                            data.new || 0,
                            data.active || 0,
                            data.completed || 0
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

    const typesCanvas =
        document.getElementById(
            "incidentTypesChart"
        );

    if (typesCanvas) {

        if (operatorTypesChart) {
            operatorTypesChart.destroy();
        }

        const types =
            data.incident_types || {};

        operatorTypesChart = new Chart(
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