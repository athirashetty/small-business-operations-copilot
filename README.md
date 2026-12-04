# Dukaan Saathi — Your Smart Business Partner

Dukaan Saathi is a full-stack, role-isolated, AI-powered small-business operations platform that connects shop owners and their customers on one unified system.

## Project Structure (Preserved)
```text
small-business-operations-copilot-main/
├── ai/                 # Gemini integration, NLP request extraction, product matching, voice commands, forecasting, business health
├── backend/            # FastAPI REST APIs, SQLAlchemy ORM, Alembic migrations, PDF generation, WhatsApp click-to-chat
├── frontend/           # React + Vite + Recharts Owner & Customer Portals
├── input/              # Browser Web Speech API helpers, language metadata & audio transcription pipeline
├── shared/schemas/     # Shared JSON schemas
├── .env.example        # Environment variable template
└── README.md           # Setup & architecture documentation
```

## Key Capabilities
- **Separate Role-Based Portals**: Independent Owner/Admin and Customer registration, login, JWT authentication, and shop-level data isolation.
- **Owner Dashboard & Operations**: Real-time KPI summary cards, 7-day sales charts, Product & Inventory CRUD with low-stock thresholds, Customer Management, Order & Request workflow, Quotations & Billing with PDF export, auditable Udhaar & Payment ledger, Supplier & Purchase Order management, and CSV/PDF reports.
- **Customer Portal**: Shop-code-scoped product catalogue, natural-language order requests with interactive review before submission, quotation acceptance/rejection, order status timeline, and transparent Udhaar & payment history.
- **Dukaan Saathi AI & Voice**: Natural-language business Q&A, voice-first shop commands with mandatory owner confirmation before financial/stock mutations, 7-day & festival-aware demand forecasting, business health scoring, and multilingual support (English, Kannada, Hindi, Tamil, Telugu, Marathi, Malayalam, and Tulu text fallback).

## Environment Setup
Copy `.env.example` to `.env` and configure values as needed:
```env
DATABASE_URL=sqlite:///./backend/dukaan_saathi.sqlite3
SECRET_KEY=change-this-to-a-long-random-secret-key
ACCESS_TOKEN_EXPIRE_MINUTES=60
REFRESH_TOKEN_EXPIRE_DAYS=7
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
WHATSAPP_BUSINESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
VITE_API_BASE_URL=http://localhost:8000
```
*Note: When `GEMINI_API_KEY` or `WHATSAPP_BUSINESS_TOKEN` is left blank, Dukaan Saathi automatically uses deterministic local NLP/forecasting fallbacks and verified `wa.me` click-to-chat draft links.*

## Running Locally
### 1. Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
