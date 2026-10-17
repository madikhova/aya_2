/* ==========================================
   QAMQOR 2.0 — CITIZEN PORTAL
========================================== */

let citizenMap = null;
let citizenMarker = null;

let cameraStream = null;
let audioStream = null;
let mediaRecorder = null;

let recordedChunks = [];
let attachedFiles = [];

let selectedRating = 0;
let currentPage = 1;

let chatSocket = null;

let localStream = null;
let peerConnection = null;
let currentCallId = null;

const ICE_SERVERS = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" }
    ]
};

/* ==========================================
   INITIALIZATION
========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    const user = await checkAuth(["citizen"]);

    if (!user) return;

    const nameElement =
        document.getElementById("citizenName");

    if (nameElement) {
        nameElement.textContent =
            user.full_name || "Азамат";
    }

    const incidentForm =
        document.getElementById("incidentForm");

    if (incidentForm) {
        incidentForm.addEventListener(
            "submit",
            submitIncident
        );
    }

    const fileInput =
        document.getElementById("incidentFiles");

    if (fileInput) {
        fileInput.addEventListener("change", event => {

            attachedFiles.push(...event.target.files);

            renderMediaPreview();
        });
    }

    const messageInput =
        document.getElementById("citizenMessageInput");

    if (messageInput) {
        messageInput.addEventListener("keydown", event => {

            if (event.key === "Enter") {
                sendCitizenMessage();
            }
        });
    }

    await loadDashboard();
    await loadMyRequests();

    connectCitizenChat();

});

/* ==========================================
   SECTION NAVIGATION
========================================== */

function showCitizenSection(sectionId, button = null) {

    document.querySelectorAll(".citizen-section")
        .forEach(section => {

            section.classList.remove("active");
        });

    const target =
        document.getElementById(sectionId);

    if (!target) return;

    target.classList.add("active");

    document.querySelectorAll(".sidebar-menu button")
        .forEach(item => {
            item.classList.remove("active");
        });

    if (button) {
        button.classList.add("active");
    }

    if (sectionId === "map") {

        setTimeout(() => {

            initializeCitizenMap();

            citizenMap.invalidateSize();

        }, 150);
    }

    if (sectionId === "requests") {
        loadMyRequests();
    }

    if (sectionId === "dashboard") {
        loadDashboard();
    }
}

/* ==========================================
   DASHBOARD STATISTICS
========================================== */

async function loadDashboard() {

    try {

        const data = await apiRequest(
            "/citizen/dashboard"
        );

        setText("totalRequests", data.total || 0);
        setText("newRequests", data.new || 0);
        setText("activeRequests", data.active || 0);
        setText("completedRequests", data.completed || 0);

    } catch (error) {

        console.error("Dashboard қатесі:", error);
    }
}

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

/* ==========================================
   INCIDENT REPORT
========================================== */

async function submitIncident(event) {

    event.preventDefault();

    const title =
        document.getElementById("incidentTitle")
            .value.trim();

    const type =
        document.getElementById("incidentType")
            .value;

    const address =
        document.getElementById("incidentAddress")
            .value.trim();

    const description =
        document.getElementById("incidentDescription")
            .value.trim();

    if (!title || !type || !address || !description) {

        alert("Барлық міндетті жолдарды толтырыңыз!");

        return;
    }

    const formData = new FormData();

    formData.append("title", title);
    formData.append("type", type);
    formData.append("address", address);
    formData.append("description", description);

    attachedFiles.forEach(file => {
        formData.append("files", file);
    });

    try {

        const response = await fetch(
            API_URL + "/incidents",
            {
                method: "POST",
                credentials: "include",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.detail || "Өтініш жіберілмеді"
            );
        }

        alert("✅ Өтініш сәтті жіберілді!");

        document.getElementById("incidentForm").reset();

        attachedFiles = [];

        renderMediaPreview();

        await stopCamera();

        await loadDashboard();

        showCitizenSection("requests");

    } catch (error) {

        alert("Қате: " + error.message);
    }
}

/* ==========================================
   CAMERA
========================================== */

async function openCamera() {

    try {

        await stopCamera();

        cameraStream =
            await navigator.mediaDevices.getUserMedia({
                video: true,
                audio: false
            });

        const video =
            document.getElementById("cameraPreview");

        video.srcObject = cameraStream;

        setText("mediaStatus", "📷 Камера қосылды");

    } catch (error) {

        alert(
            "Камераны ашу мүмкін болмады: " +
            error.message
        );
    }
}

function takePhoto() {

    const video =
        document.getElementById("cameraPreview");

    const canvas =
        document.getElementById("photoCanvas");

    if (!cameraStream || !video.videoWidth) {

        alert("Алдымен камераны ашыңыз!");

        return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const context = canvas.getContext("2d");

    context.drawImage(
        video,
        0,
        0,
        canvas.width,
        canvas.height
    );

    canvas.toBlob(blob => {

        if (!blob) return;

        const file = new File(
            [blob],
            "photo-" + Date.now() + ".jpg",
            { type: "image/jpeg" }
        );

        attachedFiles.push(file);

        renderMediaPreview();

        setText(
            "mediaStatus",
            "✅ Фото түсірілді"
        );

    }, "image/jpeg", 0.9);
}

async function stopCamera() {

    if (cameraStream) {

        cameraStream.getTracks().forEach(track => {
            track.stop();
        });

        cameraStream = null;
    }

    const video =
        document.getElementById("cameraPreview");

    if (video) {
        video.srcObject = null;
    }
}

/* ==========================================
   AUDIO RECORDING
========================================== */

async function startAudioRecording() {

    try {

        if (mediaRecorder &&
            mediaRecorder.state === "recording") {

            alert("Аудио қазір жазылып жатыр!");

            return;
        }

        audioStream =
            await navigator.mediaDevices.getUserMedia({
                audio: true
            });

        recordedChunks = [];

        const preferredType =
            "audio/webm;codecs=opus";

        const options =
            MediaRecorder.isTypeSupported(preferredType)
                ? { mimeType: preferredType }
                : {};

        mediaRecorder =
            new MediaRecorder(audioStream, options);

        mediaRecorder.ondataavailable = event => {

            if (event.data.size > 0) {
                recordedChunks.push(event.data);
            }
        };

        mediaRecorder.onstop = () => {

            const mimeType =
                mediaRecorder.mimeType || "audio/webm";

            const extension =
                mimeType.includes("mp4") ? "m4a" : "webm";

            const blob = new Blob(
                recordedChunks,
                { type: mimeType }
            );

            const file = new File(
                [blob],
                "audio-" + Date.now() + "." + extension,
                { type: mimeType }
            );

            attachedFiles.push(file);

            renderMediaPreview();

            if (audioStream) {

                audioStream.getTracks().forEach(track => {
                    track.stop();
                });

                audioStream = null;
            }

            setText(
                "mediaStatus",
                "✅ Аудио сақталды"
            );
        };

        mediaRecorder.start();

        setText(
            "mediaStatus",
            "🔴 Аудио жазылып жатыр..."
        );

    } catch (error) {

        alert(
            "Микрофонды қосу мүмкін болмады: " +
            error.message
        );
    }
}

function stopAudioRecording() {

    if (!mediaRecorder ||
        mediaRecorder.state !== "recording") {

        alert("Қазір аудио жазылып жатқан жоқ!");

        return;
    }

    mediaRecorder.stop();
}

/* ==========================================
   MEDIA PREVIEW
========================================== */

function renderMediaPreview() {

    const container =
        document.getElementById("mediaPreview");

    if (!container) return;

    container.replaceChildren();

    attachedFiles.forEach((file, index) => {

        const wrapper =
            document.createElement("div");

        wrapper.style.position = "relative";

        const url = URL.createObjectURL(file);

        let element;

        if (file.type.startsWith("image/")) {

            element = document.createElement("img");

        } else if (file.type.startsWith("video/")) {

            element = document.createElement("video");

            element.controls = true;

        } else if (file.type.startsWith("audio/")) {

            element = document.createElement("audio");

            element.controls = true;
            element.style.width = "200px";

        } else {

            URL.revokeObjectURL(url);
            return;
        }

        element.src = url;

        element.addEventListener(
            "loadeddata",
            () => URL.revokeObjectURL(url),
            { once: true }
        );

        if (element.tagName === "IMG") {

            element.addEventListener(
                "load",
                () => URL.revokeObjectURL(url),
                { once: true }
            );
        }

        const removeButton =
            document.createElement("button");

        removeButton.type = "button";
        removeButton.textContent = "✕";

        removeButton.style.cssText = `
            position:absolute;
            top:5px;
            right:5px;
            background:#ff455c;
            color:white;
            border:none;
            border-radius:50%;
            width:25px;
            height:25px;
        `;

        removeButton.onclick = () => {

            attachedFiles.splice(index, 1);

            renderMediaPreview();
        };

        wrapper.appendChild(element);
        wrapper.appendChild(removeButton);

        container.appendChild(wrapper);
    });
}

/* ==========================================
   MY REQUESTS
========================================== */

async function loadMyRequests() {

    const search =
        document.getElementById("requestSearch")
            ?.value || "";

    const status =
        document.getElementById("requestFilter")
            ?.value || "";

    const params = new URLSearchParams({
        page: currentPage,
        limit: 10,
        search: search,
        status: status
    });

    const table =
        document.getElementById("myRequestsTable");

    if (!table) return;

    try {

        const data = await apiRequest(
            "/incidents/my?" + params.toString()
        );

        table.replaceChildren();

        if (!data.items || data.items.length === 0) {

            const row = document.createElement("tr");

            const cell = document.createElement("td");

            cell.colSpan = 5;

            cell.textContent = "Өтініштер табылмады";

            row.appendChild(cell);
            table.appendChild(row);

            return;
        }

        data.items.forEach(item => {

            const row = document.createElement("tr");

            const values = [
                item.id,
                item.title,
                item.address,
                new Date(item.created_at)
                    .toLocaleDateString("kk-KZ"),
                getStatusText(item.status)
            ];

            values.forEach(value => {

                const cell = document.createElement("td");

                cell.textContent = value ?? "";

                row.appendChild(cell);
            });

            table.appendChild(row);
        });

        renderPagination(data.total || 0);

    } catch (error) {

        table.textContent =
            "Өтініштерді жүктеу мүмкін болмады: " +
            error.message;
    }
}

function getStatusText(status) {

    const statuses = {
        new: "🆕 Жаңа",
        active: "🚔 Орындалуда",
        success: "✅ Аяқталған"
    };

    return statuses[status] || status;
}

function renderPagination(total) {

    const container =
        document.getElementById("requestPagination");

    if (!container) return;

    container.replaceChildren();

    const totalPages = Math.ceil(total / 10);

    for (let page = 1; page <= totalPages; page++) {

        const button = document.createElement("button");

        button.className = "btn btn-outline";

        button.textContent = page;

        button.style.marginRight = "8px";

        button.onclick = () => {

            currentPage = page;

            loadMyRequests();
        };

        container.appendChild(button);
    }
}

/* ==========================================
   LEAFLET MAP
========================================== */

function initializeCitizenMap() {

    if (citizenMap) return;

    citizenMap = L.map("citizenMap").setView(
        [48.0196, 66.9237],
        5
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(citizenMap);
}

function getMyLocation() {

    if (!navigator.geolocation) {

        alert("Геолокация қолжетімсіз!");

        return;
    }

    navigator.geolocation.getCurrentPosition(

        position => {

            initializeCitizenMap();

            const latitude =
                position.coords.latitude;

            const longitude =
                position.coords.longitude;

            citizenMap.setView(
                [latitude, longitude],
                15
            );

            if (citizenMarker) {
                citizenMap.removeLayer(citizenMarker);
            }

            citizenMarker = L.marker([
                latitude,
                longitude
            ]).addTo(citizenMap);

            citizenMarker.bindPopup(
                "📍 Сіздің орналасқан жеріңіз"
            ).openPopup();

        },

        error => {

            alert(
                "Орналасқан жер анықталмады: " +
                error.message
            );
        }
    );
}

/* ==========================================
   CITIZEN CHAT
========================================== */

function connectCitizenChat() {

    const protocol =
        location.protocol === "https:" ? "wss:" : "ws:";

    const socketUrl =
        `${protocol}//${location.host}/ws/chat`;

    chatSocket = new WebSocket(socketUrl);

    chatSocket.onopen = () => {

        setText(
            "chatConnectionStatus",
            "🟢 Байланыс орнатылды"
        );
    };

    chatSocket.onmessage = event => {

        try {

            const message = JSON.parse(event.data);

            if (message.type === "chat") {

                addChatMessage(
                    message.text,
                    message.sender === "citizen"
                );
            }

            if (message.type === "call_signal") {

                handleCallSignal(message);
            }

        } catch (error) {

            console.error("Chat қатесі:", error);
        }
    };

    chatSocket.onclose = () => {

        setText(
            "chatConnectionStatus",
            "🔴 Байланыс үзілді"
        );
    };

    chatSocket.onerror = error => {

        console.error("WebSocket қатесі:", error);
    };
}

function sendCitizenMessage() {

    const input =
        document.getElementById("citizenMessageInput");

    const text = input.value.trim();

    if (!text) return;

    if (!chatSocket ||
        chatSocket.readyState !== WebSocket.OPEN) {

        alert("Оператормен байланыс жоқ!");

        return;
    }

    chatSocket.send(JSON.stringify({
        type: "chat",
        text: text
    }));

    addChatMessage(text, true);

    input.value = "";
}

function addChatMessage(text, isMine = false) {

    const container =
        document.getElementById("citizenChatMessages");

    const message =
        document.createElement("div");

    message.className =
        "message " + (isMine ? "sent" : "received");

    message.textContent = text;

    container.appendChild(message);

    container.scrollTop = container.scrollHeight;
}

/* ==========================================
   AUDIO / VIDEO CALLS
========================================== */

async function startVoiceCall() {

    await startCall(false);
}

async function startVideoCall() {

    await startCall(true);
}

async function startCall(withVideo) {

    try {

        if (!chatSocket ||
            chatSocket.readyState !== WebSocket.OPEN) {

            throw new Error(
                "Қоңырау серверімен байланыс жоқ"
            );
        }

        localStream =
            await navigator.mediaDevices.getUserMedia({
                audio: true,
                video: withVideo
            });

        const localVideo =
            document.getElementById("localVideo");

        localVideo.srcObject = localStream;

        peerConnection =
            new RTCPeerConnection(ICE_SERVERS);

        localStream.getTracks().forEach(track => {

            peerConnection.addTrack(
                track,
                localStream
            );
        });

        peerConnection.ontrack = event => {

            document.getElementById("remoteVideo")
                .srcObject = event.streams[0];
        };

        peerConnection.onicecandidate = event => {

            if (event.candidate) {

                sendCallSignal({
                    signal: "ice",
                    candidate: event.candidate
                });
            }
        };

        currentCallId = crypto.randomUUID();

        const offer =
            await peerConnection.createOffer();

        await peerConnection.setLocalDescription(offer);

        sendCallSignal({
            signal: "offer",
            call_id: currentCallId,
            sdp: offer
        });

        setText(
            "callStatus",
            "📞 Операторға қоңырау шалынуда..."
        );

    } catch (error) {

        alert("Қоңырау қатесі: " + error.message);

        endCall();
    }
}

function sendCallSignal(data) {

    if (!chatSocket ||
        chatSocket.readyState !== WebSocket.OPEN) {

        return;
    }

    chatSocket.send(JSON.stringify({
        type: "call_signal",
        ...data
    }));
}

async function handleCallSignal(message) {

    if (!peerConnection) return;

    try {

        if (message.signal === "answer") {

            await peerConnection.setRemoteDescription(
                new RTCSessionDescription(message.sdp)
            );

            setText(
                "callStatus",
                "🟢 Қоңырау қосылды"
            );
        }

        if (message.signal === "ice") {

            await peerConnection.addIceCandidate(
                new RTCIceCandidate(message.candidate)
            );
        }

        if (message.signal === "end") {

            endCall(false);
        }

    } catch (error) {

        console.error("WebRTC қатесі:", error);
    }
}

function toggleMicrophone() {

    if (!localStream) return;

    localStream.getAudioTracks().forEach(track => {

        track.enabled = !track.enabled;
    });
}

function toggleCamera() {

    if (!localStream) return;

    localStream.getVideoTracks().forEach(track => {

        track.enabled = !track.enabled;
    });
}

function endCall(sendSignal = true) {

    if (sendSignal && currentCallId) {

        sendCallSignal({
            signal: "end",
            call_id: currentCallId
        });
    }

    if (peerConnection) {

        peerConnection.close();

        peerConnection = null;
    }

    if (localStream) {

        localStream.getTracks().forEach(track => {
            track.stop();
        });

        localStream = null;
    }

    const localVideo =
        document.getElementById("localVideo");

    const remoteVideo =
        document.getElementById("remoteVideo");

    if (localVideo) localVideo.srcObject = null;
    if (remoteVideo) remoteVideo.srcObject = null;

    currentCallId = null;

    setText(
        "callStatus",
        "🔴 Қоңырау аяқталды"
    );
}

/* ==========================================
   SERVICE RATING
========================================== */

function setRating(value) {

    selectedRating = value;

    const buttons =
        document.querySelectorAll(".rating-stars button");

    buttons.forEach((button, index) => {

        button.style.opacity =
            index < value ? "1" : "0.3";
    });
}

async function submitRating() {

    if (selectedRating === 0) {

        alert("Алдымен баға таңдаңыз!");

        return;
    }

    const comment =
        document.getElementById("ratingComment")
            .value.trim();

    try {

        await apiRequest("/ratings", {

            method: "POST",

            body: JSON.stringify({
                rating: selectedRating,
                comment: comment
            })
        });

        alert("⭐ Бағалауыңыз қабылданды!");

        document.getElementById("ratingComment")
            .value = "";

        selectedRating = 0;

    } catch (error) {

        alert("Қате: " + error.message);
    }
}