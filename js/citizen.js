function getRequests() {
    return JSON.parse(
        localStorage.getItem("qamqorRequests")
    ) || [];
}


function saveRequests(requests) {
    localStorage.setItem(
        "qamqorRequests",
        JSON.stringify(requests)
    );
}


function showSection(sectionId, button = null) {

    document
        .querySelectorAll(".citizen-section")
        .forEach(section => {
            section.style.display = "none";
        });

    const section = document.getElementById(sectionId);

    if (section) {
        section.style.display = "block";
    }

    if (button) {
        document
            .querySelectorAll(".nav-item")
            .forEach(item => item.classList.remove("active"));

        button.classList.add("active");
    }

    if (sectionId === "requests") {
        renderRequests();
    }

    updateStatistics();
}


function submitRequest(event) {

    event.preventDefault();

    const requests = getRequests();

    const now = new Date();

    const request = {
        id: "Q-" + Date.now().toString().slice(-6),

        category:
            document.getElementById("category").value,

        priority:
            document.getElementById("priority").value,
            const request = {
    id: "Q-" + Date.now().toString().slice(-6),

    category:
        document.getElementById("category").value,

    priority:
        document.getElementById("priority").value,

    // Картадағы орналасуы
    lat: 43.2389,
    lng: 76.8897,


        address:
            document.getElementById("address").value,

        description:
            document.getElementById("description").value,

        phone:
            document.getElementById("phone").value || "Көрсетілмеген",

        date:
            now.toLocaleDateString("kk-KZ"),

        time:
            now.toLocaleTimeString(
                "kk-KZ",
                {
                    hour: "2-digit",
                    minute: "2-digit"
                }
            ),

        status: "Жаңа",

        patrol: "Тағайындалмаған",

        operatorAccepted: false,

        policeAccepted: false,

        createdAt: now.toISOString()
    };

    requests.unshift(request);

    saveRequests(requests);

    document
        .getElementById("requestForm")
        .reset();

    showNotification(
        "✅ Өтініш 102 операторына сәтті жіберілді!"
    );

    updateStatistics();

    setTimeout(() => {
        showSection("requests");
    }, 700);
}


function renderRequests() {

    const requests = getRequests();

    const container =
        document.getElementById("requestList");

    if (!container) return;


    if (requests.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <div>📭</div>
                <h3>Өтініштер жоқ</h3>
                <p>
                    Сіз әлі оқиға туралы өтініш жібермедіңіз.
                </p>
                <button
                    class="primary-btn"
                    onclick="showSection('newRequest')">
                    Өтініш беру
                </button>
            </div>
        `;

        return;
    }


    container.innerHTML =
        requests.map(request => {

            return `
                <div class="request-card">

                    <div class="request-card-top">

                        <div>
                            <span class="request-number">
                                ${request.id}
                            </span>

                            <h3>
                                ${request.category}
                            </h3>
                        </div>

                        <span class="
                            status
                            ${getStatusClass(request.status)}
                        ">
                            ${request.status}
                        </span>

                    </div>


                    <div class="request-info">

                        <p>
                            📍
                            <strong>Мекенжай:</strong>
                            ${request.address}
                        </p>

                        <p>
                            🕒
                            ${request.date}
                            ${request.time}
                        </p>

                        <p>
                            ⚠️
                            <strong>Деңгей:</strong>
                            ${request.priority}
                        </p>

                        <p>
                            🚔
                            <strong>Патруль:</strong>
                            ${request.patrol}
                        </p>

                    </div>


                    <div class="request-description">
                        ${request.description}
                    </div>


                    ${buildTimeline(request)}

                </div>
            `;

        }).join("");
}


function buildTimeline(request) {

    const statuses = [
        "Жаңа",
        "Қабылданды",
        "Патруль тағайындалды",
        "Патруль жолда",
        "Оқиға орнында",
        "Аяқталды"
    ];

    let current =
        statuses.indexOf(request.status);

    if (current === -1) current = 0;


    return `
        <div class="status-timeline">

            ${statuses.map((status, index) => `

                <div class="
                    timeline-item
                    ${index <= current ? "completed" : ""}
                ">

                    <div class="timeline-dot">
                        ${index < current ? "✓" :
                          index === current ? "●" : "○"}
                    </div>

                    <span>${status}</span>

                </div>

            `).join("")}

        </div>
    `;
}


function getStatusClass(status) {

    if (status === "Аяқталды") {
        return "status-success";
    }

    if (status === "Жаңа") {
        return "status-new";
    }

    return "status-active";
}


function updateStatistics() {

    const requests = getRequests();

    const total = requests.length;

    const completed =
        requests.filter(
            item => item.status === "Аяқталды"
        ).length;

    const patrol =
        requests.filter(
            item =>
                item.patrol &&
                item.patrol !== "Тағайындалмаған"
        ).length;

    const active = total - completed;


    setText("totalRequests", total);
    setText("activeRequests", active);
    setText("patrolRequests", patrol);
    setText("completedRequests", completed);
}


function setText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


/* CHAT */

function getMessages() {

    return JSON.parse(
        localStorage.getItem("qamqorMessages")
    ) || [];
}


function sendCitizenMessage() {

    const input =
        document.getElementById("chatInput");

    const text = input.value.trim();

    if (!text) return;


    const messages = getMessages();

    messages.push({
        sender: "citizen",
        text: text,
        time: new Date().toLocaleTimeString(
            "kk-KZ",
            {
                hour: "2-digit",
                minute: "2-digit"
            }
        )
    });


    localStorage.setItem(
        "qamqorMessages",
        JSON.stringify(messages)
    );

    input.value = "";

    renderChat();
}


function renderChat() {

    const container =
        document.getElementById("chatMessages");

    if (!container) return;


    const messages = getMessages();


    const welcome = `
        <div class="message operator-message">
            <strong>102 операторы</strong>
            <p>
                Сәлеметсіз бе! QAMQOR 102 байланыс
                орталығы. Сұрағыңызды жазыңыз.
            </p>
        </div>
    `;


    container.innerHTML =
        welcome +
        messages.map(message => `

            <div class="
                message
                ${message.sender === "citizen"
                    ? "citizen-message"
                    : "operator-message"}
            ">

                <strong>
                    ${message.sender === "citizen"
                        ? "Сіз"
                        : "102 операторы"}
                </strong>

                <p>${escapeHTML(message.text)}</p>

                <small>${message.time}</small>

            </div>

        `).join("");


    container.scrollTop =
        container.scrollHeight;
}


function escapeHTML(text) {

    const div =
        document.createElement("div");

    div.textContent = text;

    return div.innerHTML;
}


function showNotification(message) {

    const notification =
        document.getElementById("notification");

    if (!notification) return;

    notification.textContent = message;

    notification.classList.add("show");

    setTimeout(() => {
        notification.classList.remove("show");
    }, 3000);
}


document.addEventListener(
    "DOMContentLoaded",
    function() {

        updateStatistics();

        renderRequests();

        renderChat();

    }
);