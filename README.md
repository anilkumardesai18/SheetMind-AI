# SheetMind-AI
> **Bilingual (English & Kannada) AI Spreadsheet & Bill Analyst for Karnataka Shopkeepers**

[![Status](https://img.shields.io/badge/Status-Production%20Ready-brightgreen)](https://github.com/)
[![Stack](https://img.shields.io/badge/Stack-React%20%2B%20FastAPI%20%2B%20Supabase%20%2B%20Gemini-0E5A3E)](https://github.com/)

---

## 📌 Problem Statement
Small business owners and local shopkeepers across Karnataka maintain critical sales and inventory records across handwritten bills and basic Excel/CSV spreadsheets. They often lack dedicated data analysts or accessible tools to interpret sales trends, compare months, and get fast answers in **Kannada (ಕನ್ನಡ)** or **English**.

## 💡 Solution
**SheetMind-AI** turns any Excel/CSV sheet or handwritten bill photo into an interactive analytics command center and bilingual AI assistant:
- **Upload or Snap a Bill:** Upload `.xlsx` / `.xls` / `.csv` files, load a 1-click **Sample Kirana Sheet**, or snap a handwritten bill photo on mobile using the live rear-camera viewfinder.
- **Query by Text or Voice:** Ask questions in **Kannada** or **English** and listen to spoken **Text-to-Speech** replies (`Listen` / `ಕೇಳಿ`).
- **Interactive Analytics:** Explore animated KPIs, click-to-filter Donut & Bar charts, a Ranked Leaderboard, a searchable/sortable **Data Explorer** with CSV export, **Month-over-Month File Comparison**, and **WhatsApp / Print PDF** summaries.

---

## 🚀 Key Features

- **🔐 Real Supabase Auth & User Isolation:** Email/password login, signup, forgot password, editable shop profile (`user_metadata`), and per-user row isolation (`user_id` + RLS) with time-limited **Signed Storage URLs**.
- **📸 Photo to Excel + Append Mode:** Gemini Vision extracts `Item Name`, `Qty`, `Price`, and `Total` from English/Kannada bills into an editable table. Save as a new `.xlsx` or **append rows directly into an existing monthly sheet**.
- **📊 Interactive Analytics Command Center (`Insights`):**
  - Animated KPI cards (`Total Sales`, `Average`, `Records`, clickable `Top Performer`).
  - **Metric Switcher** (`Total`, `Price`, `Qty`), **Top 3 / 5 / 10** toggle, and **Bar Chart / Ranked Leaderboard** toggle.
  - **Click-to-Filter** synchronization across Donut, Bar/Leaderboard, and **Data Explorer** (live search, column sort, totals footer, CSV export).
  - **Compare Files Mode** for side-by-side revenue delta (`%`) and item comparison across two sheets.
  - **Smart Business Takeaways** + 1-click **Share on WhatsApp** and **Print / PDF**.
- **🗣️ Bilingual AI + Voice Input & Playback:** Pandas-first engine for instant numeric answers, Gemini explanations in Kannada or English, microphone voice input (`/voice-ask`), and browser Text-to-Speech playback.
- **📱 Installable PWA:** Includes `manifest.json`, app icon, and service worker (`sw.js`) for Android "Add to Home Screen" support, plus route-level `React.lazy` code splitting.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    UI["📱 React + Vite PWA\n(Tailwind, Recharts, ECharts)"]
    API["⚡ FastAPI Backend\n(Pandas-First + Auth JWT Verification)"]
    SB[("🗄️ Supabase Cloud\nAuth + PostgreSQL (uploads, chat_history)\n+ Private Storage (sheetmind-files)")]
    AI["🤖 Google Gemini AI\nVision OCR + Kannada/English Insights"]

    UI -->|"Bearer JWT + File / Query"| API
    API -->|"Verify Token + Signed URLs\nScoped DB Queries"| SB
    API -->|"Compact Summary + Pandas Result"| AI
    AI -->|"Bilingual Answer / OCR Rows"| API
    API -->|"KPIs, Rows, Charts, Answer"| UI
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Recharts, ECharts, Lucide Icons, PWA |
| **Backend** | Python 3.13, FastAPI, Pandas, openpyxl, Uvicorn |
| **Database & Auth** | Supabase Auth, PostgreSQL (RLS), Supabase Storage (Signed URLs) |
| **AI / Multimodal** | Google Gemini API (Vision OCR, Voice Transcription, Bilingual Q&A) |

---

## 🧪 Running Locally & Tests

### Backend
```bash
cd backend
pip install -r requirements.txt
# Configure backend/.env (GEMINI_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_KEY)
uvicorn main:app --reload --port 8000

# Run unit tests
python -m unittest tests/test_api.py -v
```

### Frontend
```bash
cd frontend
npm install
# Configure frontend/.env (VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
npm run dev
npm run build
```

---

## 🌐 Render Deployment (Backend)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/health` (supports `GET` and `HEAD` on `/` and `/health`)
- **Required Env Vars:** `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, and optional `CORS_ORIGINS`.
