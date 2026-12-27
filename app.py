from huggingface_hub import snapshot_download
from flask import Flask, render_template, request, jsonify, send_file
from transformers import AutoTokenizer, AutoModelForSequenceClassification
from preprocessing import preprocess_text

from pathlib import Path

import torch
import pandas as pd
import json
import io
import math

app = Flask(__name__)

BASE_DIR = Path(__file__).resolve().parent

MODEL_DIR = BASE_DIR / "model_indobert_sentimen"

MODEL_REPO = "erikapuji/model-indobert-sentimen"

RESULT_DIR = BASE_DIR / "hasil"
RESULT_DIR.mkdir(parents=True, exist_ok=True)

RESULT_FILE = RESULT_DIR / "hasil_analisis_sentimen.csv"

MAX_LENGTH = 160
MAX_ROWS = 10000

DEVICE = torch.device(
    "cuda" if torch.cuda.is_available() else "cpu"
)

app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024

ALLOWED_EXTENSIONS = {"csv"}


# ==================================================
# 2. MEMUAT MODEL DAN TOKENIZER
# ==================================================


def load_model():

    # Periksa apakah file model sudah tersedia secara lokal
    required_files = [
        "config.json",
        "model.safetensors",
        "tokenizer_config.json",
        "label_mapping.json"
    ]

    model_ready = all(
        (MODEL_DIR / filename).exists()
        for filename in required_files
    )

    # Unduh model dari Hugging Face jika belum tersedia
    if not model_ready:

        print("Mengunduh model dari Hugging Face...")

        MODEL_DIR.mkdir(parents=True, exist_ok=True)

        snapshot_download(
            repo_id=MODEL_REPO,
            local_dir=str(MODEL_DIR)
        )

        print("Model berhasil diunduh.")

    # Memuat tokenizer
    tokenizer = AutoTokenizer.from_pretrained(
        str(MODEL_DIR),
        local_files_only=True
    )

    # Memuat model IndoBERT
    model = AutoModelForSequenceClassification.from_pretrained(
        str(MODEL_DIR),
        local_files_only=True
    )

    if model.config.num_labels != 3:
        raise ValueError(
            "Model harus memiliki tiga kelas sentimen."
        )

    model.to(DEVICE)
    model.eval()

    # Membaca mapping label
    mapping_path = MODEL_DIR / "label_mapping.json"

    if mapping_path.exists():

        with open(mapping_path, "r", encoding="utf-8") as file:
            label_mapping = json.load(file)

    else:

        label_mapping = {
            "0": "Negatif",
            "1": "Netral",
            "2": "Positif"
        }

    print("\n========== INFORMASI MODEL ==========")
    print("Repository:", MODEL_REPO)
    print("Jumlah label:", model.config.num_labels)
    print("Label internal model:", model.config.id2label)
    print("Label mapping aplikasi:", label_mapping)
    print("=====================================\n")

    return tokenizer, model, label_mapping


# Model dan tokenizer dimuat satu kali
tokenizer, model, label_mapping = load_model()


# ==================================================
# 3. FUNGSI PREDIKSI SENTIMEN
# ==================================================


def predict_sentiment(text):

    text = str(text)

    if not text.strip():
        raise ValueError("Komentar tidak boleh kosong.")

    # Preprocessing
    clean = preprocess_text(text)

    if clean is None or not str(clean).strip():
        raise ValueError(
            "Komentar tidak memiliki teks setelah preprocessing."
        )

    clean = str(clean)

    # Tokenisasi
    inputs = tokenizer(
        clean,
        return_tensors="pt",
        truncation=True,
        padding="max_length",
        max_length=MAX_LENGTH
    )

    inputs = {
        key: value.to(DEVICE)
        for key, value in inputs.items()
    }

    # Prediksi model
    with torch.no_grad():

        outputs = model(**inputs)

        logits = outputs.logits

        if not torch.isfinite(logits).all():
            raise ValueError(
                "Output model mengandung nilai NaN atau Infinity."
            )

        probabilities = torch.softmax(logits, dim=1)

    probability_values = probabilities[0].cpu().tolist()

    if not all(math.isfinite(float(x)) for x in probability_values):
        raise ValueError(
            "Probabilitas prediksi mengandung nilai NaN atau Infinity."
        )

    predicted_id = int(torch.argmax(probabilities, dim=1).item())

    sentiment = label_mapping.get(
        str(predicted_id),
        label_mapping.get(predicted_id, str(predicted_id))
    )

    confidence = float(probability_values[predicted_id] * 100)

    prob_negatif = float(probability_values[0] * 100)
    prob_netral = float(probability_values[1] * 100)
    prob_positif = float(probability_values[2] * 100)

    # Validasi seluruh nilai sebelum dikirim sebagai JSON
    all_values = [
        confidence,
        prob_negatif,
        prob_netral,
        prob_positif
    ]

    if not all(math.isfinite(x) for x in all_values):
        raise ValueError("Hasil prediksi tidak valid.")

    return {
        "original_text": text,
        "clean_text": clean,
        "sentiment": sentiment,
        "confidence": round(confidence, 2),
        "prob_negatif": round(prob_negatif, 2),
        "prob_netral": round(prob_netral, 2),
        "prob_positif": round(prob_positif, 2)
    }


# ==================================================
# 4. VALIDASI FILE
# ==================================================

def allowed_file(filename):

    return (
        "." in filename
        and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS
    )


# ==================================================
# 5. HALAMAN BERANDA
# ==================================================

@app.route("/")
def index():

    return render_template(
        "index.html",

        accuracy=0.92,
        precision=0.90,
        recall=0.81,
        f1_score=0.85,

        evaluation=[
            {
                "label": "Negatif",
                "precision": 0.92,
                "recall": 0.73,
                "f1_score": 0.81,
                "support": 15
            },
            {
                "label": "Netral",
                "precision": 0.93,
                "recall": 0.98,
                "f1_score": 0.95,
                "support": 125
            },
            {
                "label": "Positif",
                "precision": 0.86,
                "recall": 0.71,
                "f1_score": 0.77,
                "support": 17
            },
            {
                "label": "Macro Average",
                "precision": 0.90,
                "recall": 0.81,
                "f1_score": 0.85,
                "support": 157
            },
            {
                "label": "Weighted Average",
                "precision": 0.92,
                "recall": 0.92,
                "f1_score": 0.92,
                "support": 157
            }
        ]
    )


# ==================================================
# 6. ANALISIS SATU KOMENTAR
# ==================================================

@app.route("/analisis")
def single_analysis():

    return render_template("single_analysis.html")


@app.route("/predict", methods=["POST"])
def predict():

    try:

        data = request.get_json(silent=True) or request.form

        comment = data.get("comment", "")

        if not str(comment).strip():

            return jsonify({
                "success": False,
                "message": "Komentar tidak boleh kosong."
            }), 400

        result = predict_sentiment(str(comment))

        return jsonify({
            "success": True,
            "result": result
        }), 200

    except Exception as e:

        app.logger.exception("Prediksi komentar gagal")

        return jsonify({
            "success": False,
            "message": str(e)
        }), 500


# ==================================================
# 7. ANALISIS DATASET CSV
# ==================================================

@app.route("/analisis-csv")
def csv_analysis():

    return render_template("csv_analysis.html")


@app.route("/predict-csv", methods=["POST"])
def predict_csv():

    try:

        if "file" not in request.files:

            return jsonify({
                "success": False,
                "message": "File CSV belum dipilih."
            }), 400

        file = request.files["file"]

        if file.filename == "":

            return jsonify({
                "success": False,
                "message": "Nama file tidak ditemukan."
            }), 400

        if not allowed_file(file.filename):

            return jsonify({
                "success": False,
                "message": "Format file harus CSV."
            }), 400

        df = pd.read_csv(file)

        if df.empty:

            return jsonify({
                "success": False,
                "message": "File CSV tidak memiliki data."
            }), 400

        if len(df) > MAX_ROWS:

            return jsonify({
                "success": False,
                "message": f"Maksimal {MAX_ROWS} komentar per proses."
            }), 400

        text_column = request.form.get("text_column")

        if not text_column or text_column not in df.columns:

            if "text" in df.columns:
                text_column = "text"

            else:

                return jsonify({
                    "success": False,
                    "message": "Kolom komentar tidak ditemukan."
                }), 400

        results = []

        for text in df[text_column]:

            if pd.isna(text) or not str(text).strip():

                results.append({
                    "clean_text": "",
                    "sentiment": "Tidak terdeteksi",
                    "confidence": 0,
                    "prob_negatif": 0,
                    "prob_netral": 0,
                    "prob_positif": 0
                })

            else:

                results.append(
                    predict_sentiment(str(text))
                )

        result_df = pd.concat(
            [
                df.reset_index(drop=True),
                pd.DataFrame(results).drop(
                    columns=["original_text"]
                )
            ],
            axis=1
        )

        # Simpan hasil analisis
        result_df.to_csv(
            RESULT_FILE,
            index=False,
            encoding="utf-8-sig"
        )

        # Siapkan file hasil unduhan
        csv_buffer = io.BytesIO()

        result_df.to_csv(
            csv_buffer,
            index=False,
            encoding="utf-8-sig"
        )

        csv_buffer.seek(0)

        return send_file(
            csv_buffer,
            mimetype="text/csv",
            as_attachment=True,
            download_name="hasil_analisis_sentimen.csv"
        )

    except Exception:

        app.logger.exception("Analisis CSV gagal")

        return jsonify({
            "success": False,
            "message": "Terjadi kesalahan saat menganalisis file CSV."
        }), 500


# ==================================================
# 8. DASHBOARD HASIL ANALISIS
# ==================================================

@app.route("/dashboard")
def dashboard():

    if not RESULT_FILE.exists():

        return render_template(
            "dashboard.html",
            has_data=False
        )

    try:

        df = pd.read_csv(RESULT_FILE)

        if df.empty or "sentiment" not in df.columns:

            return render_template(
                "dashboard.html",
                has_data=False
            )

        sentiment = (
            df["sentiment"]
            .astype(str)
            .str.strip()
            .str.lower()
        )

        negative = int((sentiment == "negatif").sum())
        neutral = int((sentiment == "netral").sum())
        positive = int((sentiment == "positif").sum())

        total = negative + neutral + positive

        if total == 0:

            return render_template(
                "dashboard.html",
                has_data=False
            )

        return render_template(
            "dashboard.html",
            has_data=True,
            total=total,
            negative=negative,
            neutral=neutral,
            positive=positive,
            negative_percent=round(
                negative / total * 100, 2
            ),
            neutral_percent=round(
                neutral / total * 100, 2
            ),
            positive_percent=round(
                positive / total * 100, 2
            )
        )

    except Exception:

        app.logger.exception("Dashboard gagal dimuat")

        return "Terjadi kesalahan saat memuat Dashboard.", 500


# ==================================================
# 9. MENJALANKAN APLIKASI
# ==================================================

if __name__ == "__main__":

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True,
        use_reloader=False
    )
