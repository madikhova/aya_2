function operatorGetRequests() {
    return JSON.parse(
        localStorage.getItem("qamqorRequests")
    ) || [];
}

function operatorSaveRequests(requests) {
    localStorage.setItem(
        "qamqorRequests",
        JSON.stringify(requests)
    );
}

function showOperatorSection(sectionId, button = null) {

    document.querySelectorAll(".operator-section")
        .forEach(section => {
            section.style.display = "none";
        });

    const target = document.getElementById(sectionId);

    if (target) {
        target.style.display = "block";
    }

    if (button) {
        document.querySelectorAll(".nav-item")
            .forEach(item => {
                item.classList.remove("active");
            });

        button.classList.add("active");
    }

    refreshOperator();
}


/* =========================
   DASHBOARD
========================= */

function refreshOperator() {

    updateOperatorStatistics();
    renderRecentRequests();
    renderNewCalls();
    renderAllIncidents();
    renderOperatorChat();
    renderAnalytics();
}


function updateOperatorStatistics() {

    const requests = operatorGetRequests();

    const newRequests =
        requests.filter(r => r.status === "Жаңа");

    const active =
        requests.filter(r =>
            r.status !== "Жаңа" &&
            r.status !== "Аяқталды"
        );

    const done =
        requests.filter(r =>
            r.status === "Аяқталды"
        );


    operatorSetText(
        "operatorNewCount",
        newRequests.length
    );

    operatorSetText(
        "newCallsBadge",
        newRequests.length
    );

    operatorSetText(
        "operatorActiveCount",
        active.length
    );

    operatorSetText(
        "operatorDoneCount",
        done.length
    );
}


function operatorSetText(id, value) {

    const element =
        document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}


/* =========================
   RECENT
========================= */

function renderRecentRequests() {

    const container =
        document.getElementById(
            "recentOperatorRequests"
        );

    if (!container) return;

    const requests =
        operatorGetRequests().slice(0, 4);


    if (requests.length === 0) {

        container.innerHTML = `
            <div class="operator-empty">
                <span>📡</span>
                <p>Жаңа шақыртулар күтілуде...</p>
            </div>
        `;

        return;
    }


    container.innerHTML =
        requests.map(request => `

            <div class="recent-call">

                <div class="call-priority
                    ${request.priority === "Шұғыл"
                        ? "critical"
                        : ""}
                ">
                    !
                </div>

                <div class="recent-call-info">

                    <strong>
                        ${escapeOperatorHTML(
                            request.category
                        )}
                    </strong>

                    <p>
                        📍
                        ${escapeOperatorHTML(
                            request.address
                        )}
                    </p>

                    <small>
                        ${request.time}
                        • ${request.id}
                    </small>

                </div>

                <span class="
                    status
                    ${operatorStatusClass(
                        request.status
                    )}
                ">
                    ${request.status}
                </span>

            </div>

        `).join("");
}


/* =========================
   NEW CALLS
========================= */

function renderNewCalls() {

    const container =
        document.getElementById(
            "newCallsContainer"
        );

    if (!container) return;


    const requests =
        operatorGetRequests()
            .filter(request =>
                request.status === "Жаңа"
            );


    if (requests.length === 0) {

        container.innerHTML = `
            <div class="empty-state">
                <div>📡</div>
                <h3>Жаңа шақыртулар жоқ</h3>
                <p>
                    Қазіргі уақытта жаңа өтініш
                    түскен жоқ.
                </p>
            </div>
        `;

        return;
    }


    container.innerHTML =
        requests.map(request => `

            <div class="emergency-request-card">

                <div class="emergency-request-header">

                    <div>
                        <span class="live-call">
                            ● ЖАҢА ШАҚЫРТУ
                        </span>

                        <h2>
                            ${escapeOperatorHTML(
                                request.category
                            )}
                        </h2>

                        <p>
                            ${request.id}
                            • ${request.date}
                            • ${request.time}
                        </p>
                    </div>

                    <span class="
                        priority-badge
                        ${request.priority === "Шұғыл"
                            ? "priority-red"
                            : ""}
                    ">
                        ⚠ ${request.priority}
                    </span>

                </div>


                <div class="call-details-grid">

                    <div>
                        <span>📍 Мекенжай</span>
                        <strong>
                            ${escapeOperatorHTML(
                                request.address
                            )}
                        </strong>
                    </div>

                    <div>
                        <span>📞 Байланыс</span>
                        <strong>
                            ${escapeOperatorHTML(
                                request.phone
                            )}
                        </strong>
                    </div>

                </div>


                <div class="call-description">

                    <span>Оқиға сипаттамасы</span>

                    <p>
                        ${escapeOperatorHTML(
                            request.description
                        )}
                    </p>

                </div>


                <div class="operator-actions">

                    <button
                        class="success-btn"
                        onclick="acceptRequest(
                            '${request.id}'
                        )">

                        ✓ Өтінішті қабылдау

                    </button>

                </div>

            </div>

        `).join("");
}


/* =========================
   ACCEPT
========================= */

function acceptRequest(id) {

    const requests =
        operatorGetRequests();

    const request =
        requests.find(item =>
            item.id === id
        );

    if (!request) return;


    request.status = "Қабылданды";
    request.operatorAccepted = true;


    operatorSaveRequests(requests);


    operatorNotification(
        "✅ Өтініш қабылданды. Енді патруль тағайындаңыз."
    );


    refreshOperator();

    showPatrolModal(id);
}


/* =========================
   PATROL MODAL
========================= */

function showPatrolModal(id) {

    const old =
        document.getElementById(
            "patrolModal"
        );

    if (old) old.remove();


    const modal =
        document.createElement("div");

    modal.id = "patrolModal";

    modal.className =
        "modal-overlay";


    modal.innerHTML = `

        <div class="modal-card">

            <button
                class="modal-close"
                onclick="closePatrolModal()">
                ×
            </button>

            <div class="modal-icon">
                🚔
            </div>

            <h2>Патруль тағайындау</h2>

            <p>
                Өтініш ${id} үшін
                патрульдік экипажды таңдаңыз.
            </p>


            <label>Патруль</label>

            <select id="patrolSelect">

                <option value="Патруль №12">
                    Патруль №12 — Алмалы
                </option>

                <option value="Патруль №21">
                    Патруль №21 — Бостандық
                </option>

                <option value="Патруль №34">
                    Патруль №34 — Медеу
                </option>

                <option value="Патруль №47">
                    Патруль №47 — Әуезов
                </option>

            </select>


            <button
                class="primary-btn modal-submit"
                onclick="assignPatrol('${id}')">

                🚔 Патрульді жіберу

            </button>

        </div>
    `;


    document.body.appendChild(modal);
}


function closePatrolModal() {

    const modal =
        document.getElementById(
            "patrolModal"
        );

    if (modal) {
        modal.remove();
    }
}


function assignPatrol(id) {

    const patrol =
        document.getElementById(
            "patrolSelect"
        ).value;


    const requests =
        operatorGetRequests();


    const request =
        requests.find(item =>
            item.id === id
        );


    if (!request) return;


    request.patrol = patrol;
    request.status =
        "Патруль тағайындалды";


    operatorSaveRequests(requests);

    closePatrolModal();


    operatorNotification(
        `🚔 ${patrol} тапсырмаға жіберілді!`
    );


    refreshOperator();
}


/* =========================
   ALL INCIDENTS
========================= */

function renderAllIncidents() {

    const table =
        document.getElementById(
            "operatorIncidentTable"
        );

    if (!table) return;


    let requests =
        operatorGetRequests();


    const search =
        document.getElementById(
            "operatorSearch"
        )?.value.toLowerCase() || "";


    const filter =
        document.getElementById(
            "operatorStatusFilter"
        )?.value || "all";


    requests =
        requests.filter(request => {

            const matchesSearch =
                request.id.toLowerCase()
                    .includes(search) ||

                request.category.toLowerCase()
                    .includes(search) ||

                request.address.toLowerCase()
                    .includes(search);


            const matchesStatus =
                filter === "all" ||
                request.status === filter;


            return (
                matchesSearch &&
                matchesStatus
            );
        });


    if (requests.length === 0) {

        table.innerHTML = `
            <tr>
                <td colspan="6"
                    style="text-align:center;">
                    Оқиғалар табылмады
                </td>
            </tr>
        `;

        return;
    }


    table.innerHTML =
        requests.map(request => `

            <tr>

                <td>
                    ${request.id}
                </td>

                <td>
                    ${escapeOperatorHTML(
                        request.category
                    )}
                </td>

                <td>
                    ${escapeOperatorHTML(
                        request.address
                    )}
                </td>

                <td>
                    ${request.time}
                </td>

                <td>
                    ${request.patrol}
                </td>

                <td>
                    <span class="
                        status
                        ${operatorStatusClass(
                            request.status
                        )}
                    ">
                        ${request.status}
                    </span>
                </td>

            </tr>

        `).join("");
}


/* =========================
   CHAT
========================= */

function operatorGetMessages() {

    return JSON.parse(
        localStorage.getItem(
            "qamqorMessages"
        )
    ) || [];
}


function sendOperatorMessage() {

    const input =
        document.getElementById(
            "operatorChatInput"
        );

    if (!input) return;


    const text =
        input.value.trim();


    if (!text) return;


    const messages =
        operatorGetMessages();


    messages.push({

        sender: "operator",

        text: text,

        time:
            new Date()
                .toLocaleTimeString(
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

    renderOperatorChat();
}


function renderOperatorChat() {

    const container =
        document.getElementById(
            "operatorChatMessages"
        );

    if (!container) return;


    const messages =
        operatorGetMessages();


    if (messages.length === 0) {

        container.innerHTML = `
            <div class="chat-empty">
                Азаматтан хабарлама жоқ
            </div>
        `;

        return;
    }


    container.innerHTML =
        messages.map(message => `

            <div class="
                message
                ${message.sender === "operator"
                    ? "citizen-message"
                    : "operator-message"}
            ">

                <strong>
                    ${message.sender === "operator"
                        ? "102 операторы"
                        : "Азамат"}
                </strong>

                <p>
                    ${escapeOperatorHTML(
                        message.text
                    )}
                </p>

                <small>
                    ${message.time}
                </small>

            </div>

        `).join("");


    container.scrollTop =
        container.scrollHeight;
}


/* =========================
   ANALYTICS
========================= */

function renderAnalytics() {

    const requests =
        operatorGetRequests();


    operatorSetText(
        "analyticsTotal",
        requests.length
    );


    operatorSetText(
        "analyticsEmergency",
        requests.filter(r =>
            r.priority === "Шұғыл"
        ).length
    );


    operatorSetText(
        "analyticsPatrol",
        requests.filter(r =>
            r.patrol !==
            "Тағайындалмаған"
        ).length
    );

    const categories = {};

    requests.forEach(request => {
        const category = request.category || "Басқа";

        if (!categories[category]) {
            categories[category] = 0;
        }

        categories[category]++;
    });

    const container =
        document.getElementById("analyticsCategories");

    if (!container) return;

    if (requests.length === 0) {
        container.innerHTML = `
            <div class="operator-empty">
                Статистика әзірге жоқ
            </div>
        `;
        return;
    }

    container.innerHTML =
        Object.entries(categories)
            .map(([name, count]) => `
                <div class="analytics-row">
                    <div class="analytics-label">
                        <span>${escapeOperatorHTML(name)}</span>
                        <strong>${count}</strong>
                    </div>
                </div>
            `)
            .join("");
}