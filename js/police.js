/* =========================================
   QAMQOR 2.0
   ПАТРУЛЬ ҚЫЗМЕТКЕРІНІҢ ПАНЕЛІ
========================================= */

document.addEventListener("DOMContentLoaded", () => {
    renderPoliceTasks();
});


/* =========================================
   ӨТІНІШТЕРДІ АЛУ
========================================= */

function policeGetRequests() {
    return JSON.parse(localStorage.getItem("qamqor_requests")) || [];
}


/* =========================================
   ӨТІНІШТЕРДІ САҚТАУ
========================================= */

function policeSaveRequests(requests) {
    localStorage.setItem(
        "qamqor_requests",
        JSON.stringify(requests)
    );
}


/* =========================================
   ПАТРУЛЬ ТАПСЫРМАЛАРЫН КӨРСЕТУ
========================================= */

function renderPoliceTasks() {

    const container =
        document.getElementById("policeTasks");

    if (!container) return;

    const requests = policeGetRequests();

    const patrolName =
        localStorage.getItem("currentPatrol")
        || "Патруль №12";

    const tasks = requests.filter(request =>
        request.patrol === patrolName
    );

    if (tasks.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <h3>Белсенді тапсырмалар жоқ</h3>
                <p>
                    Оператор жаңа шақырту тағайындаған кезде
                    ол осы жерде пайда болады.
                </p>
            </div>
        `;

        return;
    }

    container.innerHTML = tasks.map(task => {

        return `
            <div class="police-task">

                <div class="task-top">

                    <div>
                        <span class="task-number">
                            №${task.id}
                        </span>

                        <h3>
                            ${task.category || "Оқиға"}
                        </h3>
                    </div>

                    <span class="priority
                        ${task.priority === "Шұғыл"
                            ? "priority-high"
                            : ""}">
                        ${task.priority || "Орташа"}
                    </span>

                </div>

                <div class="task-info">

                    <p>
                        📍
                        <strong>Мекенжай:</strong>
                        ${task.address || "Көрсетілмеген"}
                    </p>

                    <p>
                        📝
                        <strong>Сипаттама:</strong>
                        ${task.description || "Жоқ"}
                    </p>

                    <p>
                        🚔
                        <strong>Патруль:</strong>
                        ${task.patrol}
                    </p>

                    <p>
                        📌
                        <strong>Статус:</strong>
                        ${task.status || "Қабылданды"}
                    </p>

                </div>

                <div class="task-actions">

                    <button
                        onclick="changePoliceStatus(
                            '${task.id}',
                            'Жолда'
                        )">
                        🚔 Жолға шықтым
                    </button>

                    <button
                        onclick="changePoliceStatus(
                            '${task.id}',
                            'Оқиға орнында'
                        )">
                        📍 Оқиға орнына келдім
                    </button>

                    <button
                        onclick="changePoliceStatus(
                            '${task.id}',
                            'Аяқталды'
                        )">
                        ✓ Аяқталды
                    </button>

                </div>

            </div>
        `;

    }).join("");
}


/* =========================================
   СТАТУСТЫ ӨЗГЕРТУ
========================================= */

function changePoliceStatus(id, newStatus) {

    const requests = policeGetRequests();

    const request = requests.find(
        item => String(item.id) === String(id)
    );

    if (!request) {
        alert("Өтініш табылмады");
        return;
    }

    request.status = newStatus;

    request.updatedAt =
        new Date().toLocaleString("kk-KZ");

    policeSaveRequests(requests);

    renderPoliceTasks();
    if (qamqorMap) {
    renderRequestsOnMap();
}

    showPoliceNotification(
        `Өтініш №${id}: ${newStatus}`
    );
}


/* =========================================
   ХАБАРЛАМА
========================================= */

function showPoliceNotification(message) {

    let notification =
        document.getElementById("policeNotification");

    if (!notification) {

        notification = document.createElement("div");

        notification.id = "policeNotification";

        notification.className =
            "police-notification";

        document.body.appendChild(notification);
    }

    notification.textContent = message;

    notification.classList.add("show");

    setTimeout(() => {
        notification.classList.remove("show");
    }, 2500);
}
/* =========================================
   QAMQOR 2.0 — ҚАЗАҚСТАН КАРТАСЫ
========================================= */

let qamqorMap;

function initKazakhstanMap() {

    const mapElement =
        document.getElementById("kazakhstanMap");

    if (!mapElement || typeof L === "undefined") {
        return;
    renderRequestsOnMap();
    }

    if (qamqorMap) {
        return;
    }

    // Қазақстан орталығы
    qamqorMap = L.map("kazakhstanMap", {
        zoomControl: true
    }).setView(
        [48.0196, 66.9237],
        5
    );


    // Карта қабаты
    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 19,
            attribution:
                "&copy; OpenStreetMap contributors"
        }
    ).addTo(qamqorMap);


    /* ===============================
       АЛМАТЫ — ЖКО
    =============================== */

    const accident =
        L.marker([43.2389, 76.8897])
        .addTo(qamqorMap);

    accident.bindPopup(`
        <div class="qamqor-popup">

            <strong>
                🚨 №10248 — ЖКО
            </strong>

            <p>
                Абай даңғылы, 57
            </p>

            <p>
                Алматы қаласы
            </p>

            <span>
                Басымдық:
                <b style="color:#e53935">
                    Жоғары
                </b>
            </span>

        </div>
    `);


    /* ===============================
       АЛМАТЫ — ПАТРУЛЬ
    =============================== */

    const patrol =
        L.marker([43.2450, 76.9050])
        .addTo(qamqorMap);

    patrol.bindPopup(`
        <strong>🚔 Патруль №12</strong>

        <br><br>

        Статус: Жолда

        <br>

        Қашықтық: 1.2 км
    `);


    /* ===============================
       АСТАНА
    =============================== */

    L.marker([51.1694, 71.4491])
        .addTo(qamqorMap)
        .bindPopup(`
            <strong>🚨 №10249</strong>
            <br>
            Астана қаласы
            <br>
            Жол-көлік оқиғасы
        `);


    /* ===============================
       АТЫРАУ
    =============================== */

    L.marker([47.0945, 51.9238])
        .addTo(qamqorMap)
        .bindPopup(`
            <strong>⚠️ №10250</strong>
            <br>
            Атырау қаласы
            <br>
            Қоғамдық тәртіп
        `);


    /* ===============================
       ШЫМКЕНТ
    =============================== */

    L.marker([42.3417, 69.5901])
        .addTo(qamqorMap)
        .bindPopup(`
            <strong>🚔 Патруль №21</strong>
            <br>
            Шымкент қаласы
            <br>
            Статус: қолжетімді
        `);
}


/* =========================================
   КАРТАДАН ІЗДЕУ
========================================= */

function searchMapLocation() {

    const search =
        document.getElementById("mapSearch")
            .value
            .toLowerCase()
            .trim();

    const cities = {

        "алматы": [
            43.2389,
            76.8897,
            12
        ],

        "астана": [
            51.1694,
            71.4491,
            12
        ],

        "атырау": [
            47.0945,
            51.9238,
            12
        ],

        "шымкент": [
            42.3417,
            69.5901,
            12
        ],

        "ақтөбе": [
            50.2839,
            57.1670,
            12
        ],

        "қарағанды": [
            49.8064,
            73.0855,
            12
        ]
    };


    if (cities[search]) {

        const city = cities[search];

        qamqorMap.flyTo(
            [city[0], city[1]],
            city[2],
            {
                duration: 1.5
            }
        );

    } else {

        alert(
            "Қала табылмады. " +
            "Мысалы: Алматы, Астана, Атырау"
        );
    }
}
/* =========================================
   КАРТАДА ӨТІНІШТЕРДІ КӨРСЕТУ
========================================= */

let policeMapMarkers = [];

function renderRequestsOnMap() {

    if (!qamqorMap) return;

    // Бұрынғы динамикалық маркерлерді өшіру
    policeMapMarkers.forEach(marker => {
        qamqorMap.removeLayer(marker);
    });

    policeMapMarkers = [];

    const requests = policeGetRequests();

    requests.forEach(request => {

        // Координат болмаса, өткізіп жібереміз
        if (!request.lat || !request.lng) {
            return;
        }

        const marker = L.marker([
            Number(request.lat),
            Number(request.lng)
        ]).addTo(qamqorMap);

        marker.bindPopup(`
            <div class="qamqor-popup">

                <strong>
                    🚨 №${request.id}
                </strong>

                <h3>
                    ${request.category || "Оқиға"}
                </h3>

                <p>
                    📍 ${request.address || "Мекенжай жоқ"}
                </p>

                <p>
                    ${request.description || ""}
                </p>

                <p>
                    <b>Статус:</b>
                    ${request.status || "Жаңа"}
                </p>

                <p>
                    <b>Патруль:</b>
                    ${request.patrol || "Тағайындалмаған"}
                </p>

                <button
                    onclick="openMapRequest('${request.id}')"
                    class="map-popup-button"
                >
                    Толық ақпарат
                </button>

            </div>
        `);

        policeMapMarkers.push(marker);
    });
}


/* =========================================
   КАРТАДАҒЫ ӨТІНІШТІ АШУ
========================================= */

function openMapRequest(id) {

    const requests = policeGetRequests();

    const request = requests.find(
        item => String(item.id) === String(id)
    );

    if (!request) return;

    alert(
        `Өтініш №${request.id}\n\n` +
        `Оқиға: ${request.category}\n` +
        `Мекенжай: ${request.address}\n` +
        `Статус: ${request.status}\n` +
        `Патруль: ${request.patrol}`
    );
}