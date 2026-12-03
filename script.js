const TIMER_DURATION = 300; // 5 минут (300 секунд)
const LESSON_START_HOUR = 8; // Сабақ 08:00-де басталады
const LESSON_START_MINUTE = 0;
const LESSON_END_HOUR = 13; // Сабақ 13:15-те бітеді
const LESSON_END_MINUTE = 15;
const STORAGE_INITIALIZED_KEY = 'attendanceInitializedV1';

const DEFAULT_STUDENTS = [
    { id: "STU-101", name: "Асқаров Ерлан", subject: "Веб-бағдарламалау", time: "07:58:15", status: "Қатысты" },
    { id: "STU-102", name: "Серікова Айдана", subject: "Веб-бағдарламалау", time: "07:59:40", status: "Қатысты" },
    { id: "STU-103", name: "Маратов Нұрсұлтан", subject: "Веб-бағдарламалау", time: "08:12:05", status: "Кешікті" },
    { id: "STU-104", name: "Төлегенова Динара", subject: "Веб-бағдарламалау", time: "—", status: "Келмеді" },
    { id: "STU-105", name: "Қасымов Әлихан", subject: "Веб-бағдарламалау", time: "07:57:10", status: "Қатысты" },
    { id: "STU-106", name: "Оспанова Мадина", subject: "Веб-бағдарламалау", time: "08:14:22", status: "Кешікті" },
    { id: "STU-107", name: "Жұмабаев Темірлан", subject: "Веб-бағдарламалау", time: "—", status: "Келмеді" },
    { id: "STU-108", name: "Нұрланова Аружан", subject: "Веб-бағдарламалау", time: "08:00:00", status: "Қатысты" }
];

let countdownInterval = null;
let timeLeft = TIMER_DURATION;

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// Сабақ кестесі бойынша уақытты тексеру:
// 13:15-тен асса -> { ended: true }
// 08:00-ден асса -> { ended: false, status: "Кешікті" }
// 08:00-ге дейін немесе дәл 08:00-де -> { ended: false, status: "Қатысты" }
function evaluateAttendanceTime(dateObj) {
    const startDeadline = new Date(dateObj);
    startDeadline.setHours(LESSON_START_HOUR, LESSON_START_MINUTE, 0, 0);

    const endDeadline = new Date(dateObj);
    endDeadline.setHours(LESSON_END_HOUR, LESSON_END_MINUTE, 0, 0);

    if (dateObj.getTime() > endDeadline.getTime()) {
        return { ended: true, status: null };
    }

    if (dateObj.getTime() > startDeadline.getTime()) {
        return { ended: false, status: "Кешікті" };
    }

    return { ended: false, status: "Қатысты" };
}

function getAttendanceList() {
    try {
        const initialized = localStorage.getItem(STORAGE_INITIALIZED_KEY);
        const raw = localStorage.getItem('attendanceData');

        if (!initialized && raw === null) {
            const copy = DEFAULT_STUDENTS.map(item => ({ ...item }));
            localStorage.setItem('attendanceData', JSON.stringify(copy));
            localStorage.setItem(STORAGE_INITIALIZED_KEY, 'true');
            return copy;
        }

        return JSON.parse(raw) || [];
    } catch (e) {
        return [];
    }
}

function saveAttendanceList(list) {
    localStorage.setItem(STORAGE_INITIALIZED_KEY, 'true');
    localStorage.setItem('attendanceData', JSON.stringify(list));
}

function resetDefaultStudents() {
    if (confirm("Тізімді бастапқы 8 студентке қайта келтіруге сенімдісіз бе?")) {
        const copy = DEFAULT_STUDENTS.map(item => ({ ...item }));
        saveAttendanceList(copy);
        renderTable();
    }
}

function getActiveSession() {
    try {
        return JSON.parse(localStorage.getItem('activeSessionData')) || null;
    } catch (e) {
        return null;
    }
}

function buildStudentScanUrl(token) {
    const customInput = document.getElementById('customBaseUrl');
    if (customInput && customInput.value.trim() !== "") {
        let base = customInput.value.trim().replace(/\/+$/, "");
        return `${base}/student.html?token=${encodeURIComponent(token)}`;
    }

    const currentUrl = window.location.href.split('?')[0];
    const baseUrl = currentUrl.substring(0, currentUrl.lastIndexOf('/') + 1);
    return `${baseUrl}student.html?token=${encodeURIComponent(token)}`;
}

window.onload = function () {
    if (document.getElementById('attendanceTableBody')) {
        renderTable();
        const savedSession = getActiveSession();
        if (savedSession) {
            resumeSessionUI(savedSession);
        }
    }

    if (document.getElementById('activeSubjectInfo')) {
        updateStudentSessionBanner();
        autoFillTokenFromUrl();
    }
};

function autoFillTokenFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    const tokenFromQr = urlParams.get('token');

    if (tokenFromQr) {
        const tokenInput = document.getElementById('scannedToken');
        tokenInput.value = tokenFromQr.trim().toUpperCase();
        tokenInput.readOnly = true;
        showAlert("✅ QR-код арқылы өттіңіз! ID және аты-жөніңізді жазып тіркеліңіз.", "success");
    }
}

window.addEventListener('storage', function (e) {
    if (e.key === 'attendanceData' && document.getElementById('attendanceTableBody')) {
        renderTable();
    }
    if (e.key === 'activeSessionData' && document.getElementById('activeSubjectInfo')) {
        updateStudentSessionBanner();
    }
});

function generateToken() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// ================= ОҚЫТУШЫ ФУНКЦИЯЛАРЫ =================

function startSession() {
    stopSession();

    const subject = document.getElementById('subjectSelect').value;
    const sessionData = {
        subject: subject,
        startTime: Date.now(),
        token: generateToken()
    };

    localStorage.setItem('activeSessionData', JSON.stringify(sessionData));
    resumeSessionUI(sessionData);
}

function resumeSessionUI(sessionData) {
    const qrSection = document.getElementById('qrSection');
    if (qrSection) qrSection.style.display = 'block';
    document.getElementById('subjectSelect').value = sessionData.subject;

    renderQR(sessionData.token);
    timeLeft = TIMER_DURATION;
    document.getElementById('countdown').innerText = formatTime(timeLeft);

    countdownInterval = setInterval(() => {
        timeLeft--;
        document.getElementById('countdown').innerText = formatTime(timeLeft);

        if (timeLeft <= 0) {
            const currentSession = getActiveSession();
            if (currentSession) {
                currentSession.token = generateToken();
                localStorage.setItem('activeSessionData', JSON.stringify(currentSession));
                renderQR(currentSession.token);
            }
            timeLeft = TIMER_DURATION;
            document.getElementById('countdown').innerText = formatTime(timeLeft);
        }
    }, 1000);
}

function renderQR(token) {
    document.getElementById('currentTokenText').innerText = token;

    const scanUrl = buildStudentScanUrl(token);
    const directLink = document.getElementById('qrDirectLink');
    if (directLink) {
        directLink.href = scanUrl;
        directLink.innerText = scanUrl;
    }

    const qrContainer = document.getElementById('qrcode');
    if (!qrContainer) return;
    qrContainer.innerHTML = "";

    if (typeof QRCode !== 'undefined') {
        try {
            new QRCode(qrContainer, {
                text: scanUrl,
                width: 220,
                height: 220,
                colorDark: "#000000",
                colorLight: "#ffffff",
                correctLevel: QRCode.CorrectLevel.L
            });
            return;
        } catch (err) {
            console.warn("QRCode қатесі:", err);
        }
    }

    const img = document.createElement('img');
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(scanUrl)}`;
    img.alt = "QR Code";
    qrContainer.appendChild(img);
}

function stopSession() {
    clearInterval(countdownInterval);
    localStorage.removeItem('activeSessionData');
    const qrSection = document.getElementById('qrSection');
    if (qrSection) qrSection.style.display = 'none';
}

function getBadgeClass(status) {
    if (status === "Қатысты") return "present";
    if (status === "Кешікті") return "late";
    return "absent";
}

function updateStats(list) {
    const presentEl = document.getElementById('countPresent');
    const lateEl = document.getElementById('countLate');
    const absentEl = document.getElementById('countAbsent');
    if (!presentEl || !lateEl || !absentEl) return;

    presentEl.innerText = list.filter(i => i.status === "Қатысты").length;
    lateEl.innerText = list.filter(i => i.status === "Кешікті").length;
    absentEl.innerText = list.filter(i => i.status === "Келмеді").length;
}

function changeStudentStatus(index, newStatus) {
    const list = getAttendanceList();
    if (!list[index]) return;

    list[index].status = newStatus;
    if (newStatus === "Келмеді") {
        list[index].time = "—";
    } else if (list[index].time === "—") {
        list[index].time = new Date().toLocaleTimeString('kk-KZ');
    }

    saveAttendanceList(list);
    renderTable();
}

function addAbsentStudent() {
    const idInput = document.getElementById('absentStudentId');
    const nameInput = document.getElementById('absentStudentName');
    const studentId = idInput.value.trim().toUpperCase();
    const studentName = nameInput.value.trim();

    if (!studentId || !studentName) {
        alert("Студент ID мен аты-жөнін толтырыңыз!");
        return;
    }

    const activeSession = getActiveSession();
    const subjectSelect = document.getElementById('subjectSelect');
    const subject = activeSession ? activeSession.subject : (subjectSelect ? subjectSelect.value : "Веб-бағдарламалау");

    const list = getAttendanceList();
    const existingIndex = list.findIndex(item => item.id === studentId);

    if (existingIndex !== -1) {
        list[existingIndex].name = studentName;
        list[existingIndex].subject = subject;
        list[existingIndex].status = "Келмеді";
        list[existingIndex].time = "—";
    } else {
        list.push({
            id: studentId,
            name: studentName,
            subject: subject,
            time: "—",
            status: "Келмеді"
        });
    }

    saveAttendanceList(list);
    renderTable();

    idInput.value = "";
    nameInput.value = "";
}

function renderTable() {
    const tbody = document.getElementById('attendanceTableBody');
    if (!tbody) return;

    const list = getAttendanceList();
    updateStats(list);
    tbody.innerHTML = "";

    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#888;">Әзірге ешкім тіркелмеген</td></tr>`;
        return;
    }

    list.forEach((item, index) => {
        const badgeClass = getBadgeClass(item.status);
        const row = `
            <tr>
                <td>${index + 1}</td>
                <td><strong>${item.id}</strong></td>
                <td>${item.name}</td>
                <td>${item.subject}</td>
                <td>${item.time}</td>
                <td><span class="badge ${badgeClass}">${item.status}</span></td>
                <td>
                    <select class="status-select" onchange="changeStudentStatus(${index}, this.value)">
                        <option value="Қатысты" ${item.status === "Қатысты" ? "selected" : ""}>Қатысты</option>
                        <option value="Кешікті" ${item.status === "Кешікті" ? "selected" : ""}>Кешікті</option>
                        <option value="Келмеді" ${item.status === "Келмеді" ? "selected" : ""}>Келмеді</option>
                    </select>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function clearJournal() {
    if (confirm("Барлық жазбаларды өшіруге сенімдісіз бе?")) {
        saveAttendanceList([]);
        renderTable();
    }
}

// ================= СТУДЕНТ ФУНКЦИЯЛАРЫ =================

function updateStudentSessionBanner() {
    const infoBox = document.getElementById('activeSubjectInfo');
    if (!infoBox) return;

    const session = getActiveSession();
    if (session) {
        infoBox.innerHTML = `🟢 Белсенді сабақ: <strong>${session.subject}</strong> (Уақыты: <strong>08:00 – 13:15</strong>)`;
        infoBox.style.borderLeftColor = "#059669";
    } else {
        infoBox.innerHTML = `🔴 Қазір белсенді сабақ жоқ. Оқытушының QR-кодты іске қосуын күтіңіз.`;
        infoBox.style.borderLeftColor = "#ef4444";
    }
}

function markAttendance() {
    const studentId = document.getElementById('studentId').value.trim().toUpperCase();
    const studentName = document.getElementById('studentName').value.trim();
    const inputToken = document.getElementById('scannedToken').value.trim().toUpperCase();

    const activeSession = getActiveSession();

    if (!activeSession) {
        showAlert("Қате: Қазір белсенді сабақ жоқ!", "error");
        return;
    }

    if (!studentId || !studentName || !inputToken) {
        showAlert("Қате: Барлық жолдарды толтырыңыз!", "error");
        return;
    }

    if (inputToken !== activeSession.token) {
        showAlert("Қате: QR-код жарамсыз немесе 5 минуттық уақыты өтіп кеткен! Қайта сканерлеңіз.", "error");
        return;
    }

    const nowDate = new Date();
    const evalResult = evaluateAttendanceTime(nowDate);

    if (evalResult.ended) {
        showAlert("Қате: Сабақ уақыты (13:15) аяқталды, тіркелу мүмкін емес!", "error");
        return;
    }

    const status = evalResult.status;
    const attendanceList = getAttendanceList();
    const existingIndex = attendanceList.findIndex(item => item.id === studentId);

    if (existingIndex !== -1) {
        attendanceList[existingIndex].name = studentName;
        attendanceList[existingIndex].subject = activeSession.subject;
        attendanceList[existingIndex].time = nowDate.toLocaleTimeString('kk-KZ');
        attendanceList[existingIndex].status = status;
    } else {
        attendanceList.push({
            id: studentId,
            name: studentName,
            subject: activeSession.subject,
            time: nowDate.toLocaleTimeString('kk-KZ'),
            status: status
        });
    }

    saveAttendanceList(attendanceList);

    showAlert(`Сәтті тіркелді! ${studentName} (${status})`, "success");
    document.getElementById('scannedToken').value = "";
    document.getElementById('scannedToken').readOnly = false;
}

function showAlert(message, type) {
    const alertBox = document.getElementById('statusMessage');
    alertBox.innerText = message;
    alertBox.className = `alert ${type}`;
    alertBox.style.display = 'block';
    setTimeout(() => { alertBox.style.display = 'none'; }, 4000);
}
