# SheetMind-AI
> **Bilingual (English & Kannada) AI Spreadsheet, Bill OCR & Analytics Platform for Shopkeepers**  
> **Built by Anil Kumar Desai**

[![Status](https://img.shields.io/badge/Status-Production%20Ready-brightgreen)](https://github.com/anilkumardesai18/SheetMind-AI)
[![Stack](https://img.shields.io/badge/Stack-React%20%2B%20FastAPI%20%2B%20Supabase%20%2B%20Gemini-0E5A3E)](https://github.com/anilkumardesai18/SheetMind-AI)

---

## Project Overview
**SheetMind-AI** is an AI-powered spreadsheet, bill-scanning, and business intelligence web application built for kirana store owners and small businesses. It converts Excel/CSV sheets and multi-month bill images into interactive visual dashboards, real-time bilingual (English & Kannada) voice insights, and downloadable executive PDF reports.

---

## Problem Statement
Local shopkeepers and small retailers maintain critical purchase, inventory, and sales records across handwritten bills and basic Excel/CSV files. They lack affordable tools to track multi-month spending, detect supplier price inflation, and ask business questions in **Kannada (ಕನ್ನಡ)** or **English**.

---

## Solution Summary
We built a full-stack bilingual AI analytics platform combining **FastAPI + Pandas** (deterministic metric aggregation) with **Google Gemini** (Vision OCR, natural-language Q&A, and voice transcription), backed by **Supabase** for authentication and isolated storage, and a **React + Vite PWA** frontend with interactive charts and live voice interaction.

---

## Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, ECharts, Lucide Icons, PWA
- **Backend:** Python 3.13, FastAPI, Pandas, openpyxl, ReportLab, Pillow (HarfBuzz/RAQM), Uvicorn
- **Database & Auth:** Supabase Auth, PostgreSQL (Row-Level Security), Supabase Storage (Signed URLs)
- **LLM / AI Models:** Google Gemini API (`gemini-2.5-flash` / Vision OCR, Voice Q&A, TTS)
- **Cloud / Hosting:** Vercel (Frontend), Render (Backend)
- **Version Control:** Git + GitHub

---

## Project Structure
```text
SheetMind-AI/
├── backend/
│   ├── fonts/
│   │   └── NotoSansKannada.ttf   # Kannada Unicode font for PDF rendering
│   ├── tests/
│   │   └── test_api.py           # Backend API, parser, and PDF unit tests
│   ├── main.py                   # FastAPI app, auth, Pandas-first Q&A, OCR, PDF & TTS routes
│   ├── pdf_report.py             # ReportLab + Pillow RAQM executive PDF generator
│   ├── sheet_parser.py           # Multi-sheet & stacked CSV/Excel parser
│   ├── supabase_client.py        # Supabase DB & signed storage helpers
│   ├── requirements.txt          # Python dependencies
│   └── .env.example              # Backend environment template
├── frontend/
│   ├── public/                   # PWA manifest, service worker, icons
│   ├── src/
│   │   ├── components/           # Layout, GroceryBackground, LiveVoiceModal, PdfLanguageModal, Charts, etc.
│   │   ├── context/              # AuthContext, AppContext
│   │   ├── pages/                # Home, Insights, DeepAnalytics, Files, Snap, Profile, Help
│   │   ├── utils/                # Formatters & speech synthesis helpers
│   │   ├── App.jsx               # Lazy-loaded routes & protected wrappers
│   │   └── i18n.js               # English & Kannada translations
│   ├── package.json              # Frontend dependencies
│   └── .env.example              # Frontend environment template
├── render.yaml                   # Render backend deployment config
└── README.md                     # Project documentation
```

---

## Setup & Run Instructions

### Prerequisites
- Python 3.10+ (or Conda)
- Node.js 18+ and npm
- A Supabase project and a Google Gemini API key

### 1. Clone the Repository
```bash
git clone https://github.com/anilkumardesai18/SheetMind-AI.git
cd SheetMind-AI
```

### 2. Backend Setup (Conda or venv)
```bash
# Using Conda (recommended)
conda create -n sheetmind python=3.11 -y
conda activate sheetmind

cd backend
pip install -r requirements.txt
```
Copy `backend/.env.example` to `backend/.env` and fill in your keys:
```env
GEMINI_API_KEY=your_google_gemini_api_key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_supabase_service_role_key
```
Start the FastAPI backend:
```bash
uvicorn main:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
```
Copy `frontend/.env.example` to `frontend/.env`:
```env
VITE_API_URL=http://localhost:8000
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```
Start the frontend dev server:
```bash
npm run dev
```
Build for production:
```bash
npm run build
```

---

## Deployment
- **Live Demo URL (Frontend):** `https://sheet-mind-ai-liard.vercel.app`
- **Backend Hosting:** Render (`backend/` root directory, `uvicorn main:app --host 0.0.0.0 --port $PORT`, health check `/health`).

---

## Demo Video (Mandatory)
- **YouTube Link:** `https://youtu.be/<your-demo-link>` *(Replace with your uploaded 2–3 minute YouTube demo link before final submission)*

---

## Features Implemented
- **Animated Frosted-Glass Dashboard:** Pure-CSS grocery & grain background animation with `backdrop-blur-xl` cards, dark/light theme support, and `prefers-reduced-motion` accessibility.
- **Multi-Month Bill Photo OCR (`/snap`):** Extracts line items, quantities, unit prices, and month groupings from bill images into structured Excel/CSV sheets.
- **Interactive Reports (`/insights`) & Executive Deep Dive (`/deep-analytics`):** Period-by-period spend trends, price inflation leaderboards, cumulative Pareto analysis, searchable item comparison matrix with CSV export, and automated price-spike audit alerts.
- **Visualized Bilingual PDF Reports (`/files/{id}/report.pdf`):** Prompts for English, ಕನ್ನಡ (Kannada), or Bilingual output; generates vector charts, KPI scorecards, and HarfBuzz/RAQM-shaped Kannada typography.
- **Realtime Bilingual Voice & Chat Assistant:** Ask spreadsheet questions in English or Kannada via text or live voice with instant spoken replies.

---

## Technical Architecture
```text
React + Vite PWA (Frontend)
   │  Bearer JWT + File / Query / Voice
   ▼
FastAPI Backend (Python)
   ├── Pandas-First Deterministic Engine (KPIs, Trends, Inflation, Top/Low Items)
   ├── ReportLab + Pillow RAQM (Visualized EN / KN / Bilingual PDF Reports)
   ├── Google Gemini API (Bill Vision OCR, Natural Language Q&A, Voice Transcription)
   └── Supabase Cloud (Auth JWT Verification, PostgreSQL RLS, Private Storage)
```

---

## Testing
Run the backend unit tests (health checks, auth guards, Pandas-first Q&A, multi-sheet CSV parser, and EN/KN/Bilingual PDF generation):
```bash
cd backend
python -m unittest tests/test_api.py -v
```

---

## Known Limitations
- **PDF Table Row Cap:** The Master Item Comparison Matrix in exported PDFs displays the top 25 items and the Data Preview displays the first 20 rows to keep PDF file sizes compact; full data is available via CSV export.
- **Kannada PDF Shaping Dependency:** Crisp Kannada ligature/ottakshara rendering in PDFs uses Pillow with `libraqm` (HarfBuzz); environments without `libraqm` fall back to standard text layout.
- **Browser Voice Recognition:** Live Voice uses Web Speech API (`SpeechRecognition`) where supported and falls back to `MediaRecorder` + backend transcription on unsupported mobile browsers.
- **Gemini API Quotas & OCR Accuracy:** Handwritten or low-light bill photos may require manual cell review in the Snap editor before saving, and AI responses depend on Gemini API rate limits.
- **Profile Avatar Upload:** Custom profile photo upload is currently disabled with a storage-limit notice; default shopkeeper avatar is used.

---

## References / AI Tools Used
- [FastAPI Documentation](https://fastapi.tiangolo.com/)
- [Google Gemini API](https://ai.google.dev/)
- [Supabase Documentation](https://supabase.com/docs)
- [Pandas Documentation](https://pandas.pydata.org/docs/)
- [ReportLab User Guide](https://www.reportlab.com/docs/reportlab-userguide.pdf)
- [Pillow (PIL Fork) & Libraqm](https://pillow.readthedocs.io/)
- [Noto Sans Kannada Font (Google Fonts)](https://fonts.google.com/noto/specimen/Noto+Sans+Kannada)
- [React](https://react.dev/), [Recharts](https://recharts.org/), [Apache ECharts](https://echarts.apache.org/)

---

## License
This project is licensed under the MIT License.

---

## Acknowledgements
Built by **Anil Kumar Desai** as an individual MVP submission for CloudCosmos Technologies LLP using open-source Python and React ecosystems.
