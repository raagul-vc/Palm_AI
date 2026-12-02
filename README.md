<div align="center">
  <img src="docs/assets/palm-ai-circuit.svg" alt="PALM AI — Oil Palm Plantation Intelligence" width="100%"/>
</div>

# Palm AI

**Palm AI** is an oil palm plantation intelligence platform combining multi-year block agronomy, yield forecasting, and independent RGB & multispectral UAV vision modules inside a unified Flask + React dashboard.

---

## Architecture (3 Decoupled Pillars)

Operational block records and public UAV research benchmarks are kept strictly decoupled because the drone datasets lack plantation block shapefiles and georeferenced coordinates.

```mermaid
flowchart LR
  P1["🌴 Pillar 1: Agronomic Risk<br/>42 Blocks · 2012–2024<br/>Yield · Foliar · DRIS"] --> API["⚡ Flask API<br/>/api/* · Gunicorn"]
  P2["🚁 Pillar 2: RGB UAV<br/>MOPAD Site 2<br/>YOLO11n Crown Health"] --> API
  P3["🛰️ Pillar 3: Multispectral UAV<br/>MSUAV500K 5-Band<br/>NDVI · NDRE · Vigour"] --> API
  API --> UI["🖥️ React + Vite UI<br/>Overview · Risk · Productivity · Action Center"]
```

| Pillar | Scope & Source | Status | Output |
|---|---|---|---|
| **1 · Agronomic Risk & Yield** | 42 plantation blocks (`B001–B044`, 6,552 block-months, 2012–2024) | **Operational** | Composite Risk Score (`0–100`), Random Forest yield forecast (`2025–2026`), DRIS & foliar diagnostics |
| **2 · RGB Drone UAV** | MOPAD Site 2 · Custom `YOLO11n` (`50` epochs) | **Demo (Unmapped)** | Crown health breakdown (`mAP50: 0.9799`, `Recall: 0.9899`, `500` crops) |
| **3 · Multispectral UAV** | MSUAV500K Altum 5-band (`34` GeoTIFF tiles) | **Demo (Unmapped)** | Pure-canopy `NDVI (0.8859)`, `NDRE (0.5069)`, `MHS (92.00)` |

---

## Core Capabilities

- **Block Risk Screening (`0–100`):** Weighted score across Yield Gap (`40%`), Foliar Nutrients (`25%`), and DRIS Imbalance (`15%`), dynamically renormalized by available measurements (`LOW < 40`, `MEDIUM 40–69`, `HIGH ≥ 70`).
- **Yield Forecasting & Validation:** Saved Random Forest projections (`models/yield_forecast_model.pkl`, `outputs/yield_forecast_cache.csv`) with held-out 2023–2024 validation metrics (`MAE`, `RMSE`, `R²`, `MAPE`).
- **UAV Canopy & Multispectral Demos:** Separate inspection queues for RGB crown detection (`Healthy`, `Small`, `Yellow`, `Dead`) and 5-band vigour strata (`High`, `Moderate`, `Background`).
- **Weather & Soil Context:** Estate-level monthly weather (`NASA POWER`) and observed soil samples reported strictly as context without synthetic imputation.

---

## Quick Start

```powershell
# 1. Install Python dependencies
python -m pip install -r requirements.txt

# 2. Build React + Vite frontend
cd frontend
npm ci
npm run build
cd ..

# 3. Start unified Flask + React server (http://127.0.0.1:5000)
python backend/api.py
```

For local dev hot-reload, run `python backend/api.py` in one terminal and `cd frontend && npm run dev` in another.

<details>
<summary><b>Docker, Render Deployment &amp; API Routes</b></summary>

### Docker / Render
Single-service container defined in `Dockerfile` and `render.yaml` (serves React SPA + `/api/*` via Gunicorn on `0.0.0.0:$PORT`):
```bash
docker build -t palm-ai .
docker run --rm -p 10000:10000 -e PORT=10000 palm-ai
```

### API Endpoints (`/api/*`)
`GET /api/health` · `/api/risk` · `/api/multi-source-risk` · `/api/nutrients` · `/api/nutrient-reference` · `/api/dris` · `/api/dris-reference` · `/api/weather` · `/api/weather-correlation` · `/api/monthly-weather` · `/api/productivity` · `/api/production` · `/api/harvest-production` · `/api/yield-forecast` · `/api/model-validation` · `/api/age-seed` · `/api/seasonality` · `/api/soil` · `/api/data-quality` · `/api/fertilizer-plan`

</details>

---

## Project Structure & Tests

```text
backend/     Flask API, risk engine, yield validation, DB & audit scripts
frontend/    React + Vite dashboard (Overview, Risk, Diagnostics, Weather, Productivity)
drone/       YOLO11n RGB drone weights and evaluation artifacts
models/      Saved yield_forecast_model.pkl
outputs/     Generated block diagnostics, risk scores, forecast cache & validation CSVs
data/        Master FFB/leaf/soil/weather dataset & DRIS references
tests/       Data integrity, risk consistency & API test suite
```

```powershell
# Run integrity & API tests
.\venv\Scripts\python.exe -m unittest tests.test_data_integrity -v

# Frontend lint & build
cd frontend && npm run lint && npm run build
```

> **Note:** Risk scores and yield outputs are screening aids for plantation diagnostics, not automated fertilizer prescriptions or replanting decisions.
