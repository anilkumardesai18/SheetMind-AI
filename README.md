# SheetMind-AI
> **AI Data Analyst for Small Businesses in Tier-2 India**

[![Status](https://img.shields.io/badge/Status-Phase%202%20Complete-brightgreen)](https://github.com/)
[![Built For](https://img.shields.io/badge/Event-CloudCosmos%20Hiring%20Drive-blue)](https://github.com/)

---

## 📌 Problem Statement
Small business owners and local shopkeepers across Tier-2 and rural India maintain critical transaction and sales data across handwritten notebooks and basic Excel spreadsheets. However, they lack access to dedicated data analysts or complex business intelligence tools to interpret their numbers, identify trends, and make informed business decisions.

## 💡 Solution
**SheetMind-AI** bridges this gap by acting as an accessible, multilingual AI data analyst:
- **Input:** Upload an Excel/CSV file or snap a photo of a physical bill/ledger.
- **Query:** Ask business questions naturally in **Kannada** or **English** (via text or voice).
- **Output:** Receive interactive visual charts and plain-language summaries in under **10 seconds**.

---

## 🚀 Key Features

- 📸 **Photo to Excel:** Snap or upload photos of handwritten bills or physical khata registers (English & Kannada). Multimodal Gemini Vision extracts `Date`, `Item`, `Qty`, and `Price` into structured tabular data.
- ✍️ **Editable Table:** Review and correct OCR results with an intuitive inline editor, add/remove rows, and click **"Save as Excel"** or download the generated `.xlsx` file.
- 🗣️ **Kannada AI:** Native multilingual intelligence supporting natural queries in both **Kannada (ಕನ್ನಡ)** and **English**, delivering explanations in the user's preferred language.
- ⚡ **High Performance Engine (Handles 1465 rows in 3.45 sec):** Pandas-first architecture with pre-computed summaries, in-memory caching, and compact AI prompt payload guarantees lightning-fast answers even on large datasets.
- 📊 **Auto Charts with Plotly:** Dynamic, interactive charts (bar, line, pie) with auto-shortened category labels, percentage breakdown tags, and full details on hover.
- 💬 **WhatsApp Daily Report:** Automated end-of-day sales snapshots and performance summaries directly to WhatsApp *(Roadmap)*.
- 📄 **PDF Download:** One-click export for executive-ready analytics reports and visual dashboards *(Roadmap)*.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["📱 Shopkeeper Phone / Web UI\n(Tailwind CSS + Plotly.js)"]
    API["⚡ FastAPI Backend\n(Pandas-First Engine)"]
    SB[("🗄️ Supabase Cloud\nPostgreSQL (uploads, chat_history, photo_bills)\n+ Storage (sheetmind-files)")]
    AI["🤖 Google Gemini AI\nVision OCR (2.5 Flash)\n& Kannada/English Explanations"]

    UI -->|"Excel / CSV / Bill Photo\n& Question (EN / ಕನ್ನಡ)"| API
    API -->|"Save File & Metadata\nFetch History"| SB
    API -->|"Summary + Pandas Result\nor Bill Image"| AI
    AI -->|"Bilingual Answer\n& Extracted Table"| API
    API -->|"Answer + Plotly Chart\n+ file_url (<8s)"| UI
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend** | Python, FastAPI, Pandas, openpyxl |
| **Frontend** | HTML5, Tailwind CSS, Plotly.js |
| **AI / Multimodal** | Google Gemini Vision & Flash API (gemini-2.5-flash / gemini-3.1-flash-lite) |
| **Data Visualization** | Plotly |

---

## 🚦 Project Status

- **Current Status:** 🚀 Phase 2 (Photo to Excel & High-Performance Pandas Engine) Complete
- **Milestone:** Developed for the **CloudCosmos Hiring Drive**

---

## 🌐 Render Deployment (Backend)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/health` (supports `GET` and `HEAD` on `/` and `/health`)
