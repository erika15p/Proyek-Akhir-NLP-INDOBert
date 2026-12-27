
// ==========================================
// 1. ANALISIS SATU KOMENTAR
// ==========================================

const sentimentForm = document.getElementById("sentimentForm");

if (sentimentForm) {

    sentimentForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const comment = document.getElementById("comment").value.trim();
        const button = document.getElementById("analyzeButton");
        const loading = document.getElementById("loading");
        const resultSection = document.getElementById("resultSection");
        const errorBox = document.getElementById("errorBox");

        resultSection.classList.add("hidden");
        errorBox.classList.add("hidden");

        if (!comment) {
            showError("Komentar tidak boleh kosong.");
            return;
        }

        button.disabled = true;
        button.textContent = "Menganalisis...";
        loading.classList.remove("hidden");

        try {

            const response = await fetch("/predict", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    comment: comment
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Analisis gagal.");
            }

            displaySentimentResult(data.result);

        } catch (error) {

            showError(error.message);

        } finally {

            loading.classList.add("hidden");
            button.disabled = false;
            button.textContent = "Analisis Sentimen";
        }
    });
}


// ==========================================
// 2. MENAMPILKAN HASIL SENTIMEN
// ==========================================

function displaySentimentResult(result) {

    const resultSection = document.getElementById("resultSection");

    document.getElementById("sentimentResult").textContent =
        result.sentiment;

    document.getElementById("confidenceResult").textContent =
        result.confidence + "%";

    document.getElementById("cleanText").textContent =
        result.clean_text;

    updateProbability(
        "negative",
        result.prob_negatif
    );

    updateProbability(
        "neutral",
        result.prob_netral
    );

    updateProbability(
        "positive",
        result.prob_positif
    );

    resultSection.classList.remove("hidden");

    resultSection.scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


// ==========================================
// 3. MEMPERBARUI PROBABILITAS
// ==========================================

function updateProbability(type, value) {

    const percentage = Math.max(
        0,
        Math.min(100, Number(value) || 0)
    );

    document.getElementById(type + "Value").textContent =
        percentage.toFixed(2) + "%";

    document.getElementById(type + "Bar").style.width =
        percentage + "%";
}


// ==========================================
// 4. MENAMPILKAN PESAN ERROR
// ==========================================

function showError(message) {

    const errorBox = document.getElementById("errorBox");
    const errorMessage = document.getElementById("errorMessage");

    if (errorBox && errorMessage) {

        errorMessage.textContent = message;
        errorBox.classList.remove("hidden");
    }
}


// ==========================================
// 5. RESET ANALISIS KOMENTAR
// ==========================================

function resetAnalysis() {

    const form = document.getElementById("sentimentForm");

    if (form) {
        form.reset();
    }

    document.getElementById("resultSection").classList.add("hidden");
    document.getElementById("errorBox").classList.add("hidden");

    document.getElementById("comment").focus();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


// ==========================================
// 6. MENAMPILKAN NAMA FILE CSV
// ==========================================

const csvFileInput = document.getElementById("csvFile");

if (csvFileInput) {

    csvFileInput.addEventListener("change", function () {

        const fileName = document.getElementById("fileName");

        fileName.textContent = this.files.length
            ? this.files[0].name
            : "Belum ada file dipilih";
    });
}


// ==========================================
// 7. ANALISIS DATASET CSV
// ==========================================

const csvForm = document.getElementById("csvForm");

if (csvForm) {

    csvForm.addEventListener("submit", async function (event) {

        event.preventDefault();

        const fileInput = document.getElementById("csvFile");
        const columnInput = document.getElementById("textColumn");

        const loading = document.getElementById("csvLoading");
        const errorBox = document.getElementById("csvError");
        const successBox = document.getElementById("csvSuccess");
        const button = document.getElementById("csvAnalyzeButton");

        errorBox.classList.add("hidden");
        successBox.classList.add("hidden");

        if (!fileInput.files.length) {
            showCsvError("Silakan pilih file CSV terlebih dahulu.");
            return;
        }

        const file = fileInput.files[0];

        if (!file.name.toLowerCase().endsWith(".csv")) {
            showCsvError("File harus memiliki format CSV.");
            return;
        }

        const formData = new FormData();

        formData.append("file", file);
        formData.append("text_column", columnInput.value.trim());

        button.disabled = true;
        button.textContent = "Memproses...";
        loading.classList.remove("hidden");

        try {

            const response = await fetch("/predict-csv", {
                method: "POST",
                body: formData
            });

            if (!response.ok) {

                const errorData = await response.json();

                throw new Error(
                    errorData.message || "Analisis CSV gagal."
                );
            }

            const blob = await response.blob();

            const downloadUrl = URL.createObjectURL(blob);

            const downloadLink =
                document.getElementById("downloadResult");

            downloadLink.href = downloadUrl;
            downloadLink.download = "hasil_analisis_sentimen.csv";

            successBox.classList.remove("hidden");

            successBox.scrollIntoView({
                behavior: "smooth"
            });

        } catch (error) {

            showCsvError(error.message);

        } finally {

            loading.classList.add("hidden");
            button.disabled = false;
            button.textContent = "Mulai Analisis";
        }
    });
}


// ==========================================
// 8. ERROR CSV
// ==========================================

function showCsvError(message) {

    const errorBox = document.getElementById("csvError");
    const errorMessage = document.getElementById("csvErrorMessage");

    if (errorBox && errorMessage) {

        errorMessage.textContent = message;
        errorBox.classList.remove("hidden");
    }
}


// ==========================================
// 9. MEMBACA FILE CSV UNTUK DASHBOARD
// ==========================================

const dashboardForm = document.getElementById("dashboardForm");

if (dashboardForm) {

    dashboardForm.addEventListener("submit", function (event) {

        event.preventDefault();

        const fileInput = document.getElementById("dashboardFile");

        const errorBox = document.getElementById("dashboardError");
        const resultSection = document.getElementById("dashboardResults");

        errorBox.classList.add("hidden");
        resultSection.classList.add("hidden");

        if (!fileInput.files.length) {
            showDashboardError("Silakan pilih file hasil analisis CSV.");
            return;
        }

        const file = fileInput.files[0];

        if (!file.name.toLowerCase().endsWith(".csv")) {
            showDashboardError("File harus memiliki format CSV.");
            return;
        }

        const reader = new FileReader();

        reader.onload = function (event) {

            try {

                const rows = parseCSV(event.target.result);

                if (rows.length < 2) {
                    throw new Error("File CSV tidak memiliki data.");
                }

                const headers = rows[0].map(
                    header => header.trim().toLowerCase()
                );

                const sentimentIndex = headers.indexOf("sentiment");

                if (sentimentIndex === -1) {
                    throw new Error(
                        "Kolom sentiment tidak ditemukan. Gunakan file hasil analisis."
                    );
                }

                const counts = {
                    Negatif: 0,
                    Netral: 0,
                    Positif: 0
                };

                rows.slice(1).forEach(row => {

                    const sentiment = (
                        row[sentimentIndex] || ""
                    ).trim().toLowerCase();

                    if (sentiment === "negatif") {
                        counts.Negatif++;
                    } else if (sentiment === "netral") {
                        counts.Netral++;
                    } else if (sentiment === "positif") {
                        counts.Positif++;
                    }
                });

                displayDashboard(counts);

            } catch (error) {

                showDashboardError(error.message);
            }
        };

        reader.onerror = function () {
            showDashboardError("Gagal membaca file CSV.");
        };

        reader.readAsText(file, "UTF-8");
    });
}


// ==========================================
// 10. PARSER CSV
// ==========================================

function parseCSV(text) {

    const rows = [];
    let row = [];
    let value = "";
    let insideQuotes = false;

    text = text.replace(/^\uFEFF/, "");

    for (let i = 0; i < text.length; i++) {

        const char = text[i];
        const nextChar = text[i + 1];

        if (char === '"') {

            if (insideQuotes && nextChar === '"') {
                value += '"';
                i++;
            } else {
                insideQuotes = !insideQuotes;
            }

        } else if (char === "," && !insideQuotes) {

            row.push(value);
            value = "";

        } else if (
            (char === "\n" || char === "\r") &&
            !insideQuotes
        ) {

            if (char === "\r" && nextChar === "\n") {
                i++;
            }

            row.push(value);

            if (row.some(cell => cell.trim() !== "")) {
                rows.push(row);
            }

            row = [];
            value = "";

        } else {

            value += char;
        }
    }

    row.push(value);

    if (row.some(cell => cell.trim() !== "")) {
        rows.push(row);
    }

    return rows;
}


// ==========================================
// 11. MENAMPILKAN DASHBOARD
// ==========================================

let barChart = null;
let pieChart = null;

function displayDashboard(counts) {

    const total =
        counts.Negatif +
        counts.Netral +
        counts.Positif;

    if (total === 0) {
        showDashboardError(
            "Tidak ditemukan hasil sentimen yang valid."
        );
        return;
    }

    const negativePercent = counts.Negatif / total * 100;
    const neutralPercent = counts.Netral / total * 100;
    const positivePercent = counts.Positif / total * 100;

    document.getElementById("totalComments").textContent = total;

    document.getElementById("negativeCount").textContent =
        counts.Negatif;

    document.getElementById("neutralCount").textContent =
        counts.Netral;

    document.getElementById("positiveCount").textContent =
        counts.Positif;

    document.getElementById("negativePercent").textContent =
        negativePercent.toFixed(2) + "%";

    document.getElementById("neutralPercent").textContent =
        neutralPercent.toFixed(2) + "%";

    document.getElementById("positivePercent").textContent =
        positivePercent.toFixed(2) + "%";


    // Tabel persentase

    document.getElementById("tableNegative").textContent =
        counts.Negatif;

    document.getElementById("tableNeutral").textContent =
        counts.Netral;

    document.getElementById("tablePositive").textContent =
        counts.Positif;

    document.getElementById("tableNegativePercent").textContent =
        negativePercent.toFixed(2) + "%";

    document.getElementById("tableNeutralPercent").textContent =
        neutralPercent.toFixed(2) + "%";

    document.getElementById("tablePositivePercent").textContent =
        positivePercent.toFixed(2) + "%";


    // Menampilkan bagian dashboard

    document.getElementById("dashboardResults")
        .classList.remove("hidden");


    // Menghapus grafik sebelumnya jika ada

    if (barChart) {
        barChart.destroy();
    }

    if (pieChart) {
        pieChart.destroy();
    }


    // Grafik batang

    const barContext = document
        .getElementById("sentimentBarChart")
        .getContext("2d");

    barChart = new Chart(barContext, {

        type: "bar",

        data: {
            labels: ["Negatif", "Netral", "Positif"],

            datasets: [{
                label: "Jumlah Komentar",

                data: [
                    counts.Negatif,
                    counts.Netral,
                    counts.Positif
                ],

                backgroundColor: [
                    "#ef5350",
                    "#f5a623",
                    "#22a06b"
                ],

                borderRadius: 8
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true,

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });


    // Grafik pie

    const pieContext = document
        .getElementById("sentimentPieChart")
        .getContext("2d");

    pieChart = new Chart(pieContext, {

        type: "pie",

        data: {
            labels: ["Negatif", "Netral", "Positif"],

            datasets: [{
                data: [
                    counts.Negatif,
                    counts.Netral,
                    counts.Positif
                ],

                backgroundColor: [
                    "#ef5350",
                    "#f5a623",
                    "#22a06b"
                ],

                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true,

            plugins: {
                legend: {
                    position: "bottom"
                }
            }
        }
    });

    document.getElementById("dashboardResults")
        .scrollIntoView({
            behavior: "smooth",
            block: "start"
        });
}


// ==========================================
// 12. ERROR DASHBOARD
// ==========================================

function showDashboardError(message) {

    const errorBox = document.getElementById("dashboardError");
    const errorMessage = document.getElementById(
        "dashboardErrorMessage"
    );

    errorMessage.textContent = message;

    errorBox.classList.remove("hidden");
}
