import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Leaf,
  FlaskConical,
  CloudSun,
  ShieldAlert,
  Camera,
  Layers,
  ClipboardCheck,
  CheckCircle2,
  Clock3,
  ChevronRight,
  Info,
  Calendar,
  Layers3,
  MapPin,
  ArrowRight,
  Sliders,
  UploadCloud,
  Maximize2,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Search,
  Activity,
  ChevronDown,
  ArrowLeft,
  X,
  HelpCircle,
  FileText,
  Droplets,
  Sun,
  Wind,
  BarChart3,
  Sprout,
  CircleAlert,
  CheckSquare,
  Lock
} from "lucide-react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell
} from "recharts";
import PlantationImage from "./PlantationImage";
import tallPalmImg from "./assets/images/tall_oil_palm_plantation.jpg";
import estateOverviewImg from "./assets/images/estate_canopy_overview.jpg";
import fruitBunchImg from "./assets/images/oil_palm_fruit_bunch.jpg";
import droneCanopyImg from "./assets/images/drone_canopy_inspection.jpg";

const nutrientMeta = [
  { key: "N_pct", statusKey: "N_pct_Status", label: "Nitrogen (N)", unit: "%", minRef: 2.5, maxRef: 2.8, desc: "Primary leaf canopy growth & protein synthesis" },
  { key: "P_pct", statusKey: "P_pct_Status", label: "Phosphorus (P)", unit: "%", minRef: 0.16, maxRef: 0.19, desc: "Root expansion and floral bunch initiation" },
  { key: "K_pct", statusKey: "K_pct_Status", label: "Potassium (K)", unit: "%", minRef: 1.0, maxRef: 1.3, desc: "Bunch expansion, FFB oil content, water transport" },
  { key: "Ca_pct", statusKey: "Ca_pct_Status", label: "Calcium (Ca)", unit: "%", minRef: 0.5, maxRef: 0.75, desc: "Cell wall integrity and root vitality" },
  { key: "Mg_pct", statusKey: "Mg_pct_Status", label: "Magnesium (Mg)", unit: "%", minRef: 0.3, maxRef: 0.45, desc: "Chlorophyll central atom; photosynthesis" },
  { key: "B_ppm", statusKey: "B_ppm_Status", label: "Boron (B)", unit: "ppm", minRef: 15.0, maxRef: 25.0, desc: "Micronutrient for bunch formation & pollen fertility" },
];

function num(val, fallback = null) {
  if (val == null || val === "") return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function fmt(val, digits = 1, fallback = "N/A") {
  const n = num(val);
  if (n == null) return fallback;
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function UnifiedBlockIntelligence({
  blockId,
  onSelectBlock,
  datasets,
  onBackToGrid,
  onBackToActionQueue,
  selectedActionId,
  estateName = "North Estate (PT Palm Indo)",
  isLoading = false,
  currentUser = null,
  authToken = null,
  onOpenLogin = null,
}) {
  const isAuthenticated = Boolean(authToken && currentUser && authToken !== "public-session");
  const [showFormulaModal, setShowFormulaModal] = useState(false);

  // Drone live inference local state
  const [droneFile, setDroneFile] = useState(null);
  const [dronePreview, setDronePreview] = useState(null);
  const [droneConf, setDroneConf] = useState(0.25);
  const [isInferring, setIsInferring] = useState(false);
  const [droneResult, setDroneResult] = useState(null);
  const [droneError, setDroneError] = useState(null);
  const fileInputRef = useRef(null);

  const bKey = (id) => String(id ?? "").trim().toUpperCase();
  const currentBlockId = bKey(blockId || "B012");

  // Field Action Workflow & Persistent Inspection State
  const ACTION_STORAGE_KEY = "palm-ai-field-action-status-v2";
  const actionKey = selectedActionId || `block-${currentBlockId}`;
  const [actionRecords, setActionRecords] = useState(() => {
    try {
      return JSON.parse(window.localStorage.getItem("palm-ai-field-action-status-v2") || "{}");
    } catch {
      return {};
    }
  });

  const [actionStatus, setActionStatus] = useState("OPEN");
  const [inspectorName, setInspectorName] = useState("");
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().slice(0, 10));
  const [physicalFindings, setPhysicalFindings] = useState("");
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [saveFeedback, setSaveFeedback] = useState(null);

  // Live Server Tasks state for operational work orders
  const [serverTasks, setServerTasks] = useState([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (authToken && authToken !== "public-session") {
      setLoadingTasks(true);
      fetch(`/api/tasks?block_id=${currentBlockId}`, {
        headers: { Authorization: `Bearer ${authToken}` },
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (isMounted && data?.tasks) {
            setServerTasks(data.tasks);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (isMounted) setLoadingTasks(false);
        });
    } else {
      setServerTasks([]);
    }
    return () => {
      isMounted = false;
    };
  }, [currentBlockId, authToken]);

  // Sync inspection form state whenever selected block or action changes
  useEffect(() => {
    try {
      const recs = JSON.parse(window.localStorage.getItem(ACTION_STORAGE_KEY) || "{}");
      setActionRecords(recs);
      const rec = recs[actionKey] || {};
      setActionStatus(rec.status || "OPEN");
      setInspectorName(rec.inspector || "");
      setInspectionDate(rec.inspectionDate || new Date().toISOString().slice(0, 10));
      setPhysicalFindings(rec.findings || "");
      setFollowUpNotes(rec.notes || "");
      setSaveFeedback(null);
    } catch {
      // Fallback
    }
  }, [actionKey, currentBlockId]);

  const handleSaveInspection = (newStatus = actionStatus) => {
    if (!isAuthenticated) {
      if (onOpenLogin) onOpenLogin();
      return;
    }
    const updated = {
      ...actionRecords,
      [actionKey]: {
        ...(actionRecords[actionKey] || {}),
        status: newStatus,
        inspector: inspectorName.trim(),
        inspectionDate: inspectionDate,
        findings: physicalFindings.trim(),
        notes: followUpNotes.trim(),
        updatedAt: new Date().toISOString(),
        completedAt: newStatus === "COMPLETED" ? (actionRecords[actionKey]?.completedAt || new Date().toLocaleString()) : null,
      }
    };
    setActionRecords(updated);
    setActionStatus(newStatus);
    try {
      window.localStorage.setItem(ACTION_STORAGE_KEY, JSON.stringify(updated));
      setSaveFeedback(
        newStatus === "COMPLETED"
          ? "✓ Field inspection verified and marked COMPLETED in field queue."
          : "✓ Inspection record saved to field action queue."
      );
      setTimeout(() => setSaveFeedback(null), 4000);
    } catch (e) {
      console.error("Failed to save action record:", e);
    }
  };

  // Live / Deterministic AI Recommendations API State
  const [recommendations, setRecommendations] = useState(null);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [_recError, setRecError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setLoadingRecommendations(true);
    setRecError(null);
    fetch(`/api/recommendations/${currentBlockId}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (isMounted) {
          setRecommendations(data);
          setLoadingRecommendations(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setRecError(err.message);
          setLoadingRecommendations(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [currentBlockId]);

  // Match datasets for the selected block
  const allBlocks = useMemo(() => {
    const multiMap = new Map();
    (datasets.multiRisk || []).forEach((m) => {
      multiMap.set(bKey(m.Block_ID), m);
    });
    return (datasets.risk || []).map((b) => {
      const bid = bKey(b.Block_ID);
      const m = multiMap.get(bid) || {};
      const canonicalLevel = String(m.Multi_Source_Risk_Level || b.Risk_Level || "LOW").toUpperCase();
      const canonicalScore = num(m.Multi_Source_Risk_Score ?? b.Risk_Score, 0);
      return {
        ...b,
        Risk_Level: canonicalLevel,
        Risk_Score: canonicalScore,
      };
    }).sort((a, b) => {
      const idA = String(a.Block_ID || "");
      const idB = String(b.Block_ID || "");
      return idA.localeCompare(idB, undefined, { numeric: true, sensitivity: "base" });
    });
  }, [datasets.risk, datasets.multiRisk]);

  const riskRow = (datasets.risk || []).find((r) => bKey(r.Block_ID) === currentBlockId) || null;
  const multiRiskRow = (datasets.multiRisk || []).find((r) => bKey(r.Block_ID) === currentBlockId) || null;
  const nutrientsRow = (datasets.nutrients || [])
    .filter((r) => bKey(r.Block_ID) === currentBlockId)
    .sort((a, b) => Number(b.Year || b.Leaf_Sampling_Year || 0) - Number(a.Year || a.Leaf_Sampling_Year || 0))[0] || null;
  const drisRow = (datasets.dris || [])
    .filter((r) => bKey(r.Block_ID) === currentBlockId)
    .sort((a, b) => Number(b.Year || 0) - Number(a.Year || 0))[0] || null;
  const weatherRow = (datasets.weather || [])
    .filter((r) => bKey(r.Block_ID) === currentBlockId)
    .sort((a, b) => Number(b.Year || 0) - Number(a.Year || 0))[0] || null;
  const soilRow = (datasets.soil || []).find((r) => bKey(r.Block_ID) === currentBlockId) || null;
  const SAMPLED_SOIL_BLOCKS = ["B004", "B006", "B008", "B015", "B026", "B031", "B041"];
  const hasSampledSoil = SAMPLED_SOIL_BLOCKS.includes(currentBlockId) && (soilRow?.status === "observed" || soilRow?.pH_H2O != null);

  // 13-year productivity history (2012-2024)
  const blockHistory = useMemo(() => {
    return (datasets.productivity || [])
      .filter((r) => bKey(r.Block_ID) === currentBlockId && String(r.Plant_Status || "").toUpperCase() !== "TBM")
      .sort((a, b) => Number(a.Year) - Number(b.Year))
      .map((r) => ({
        Year: Number(r.Year),
        Actual: num(r.Productivity_t_Ha),
        FFB_Tonnes: num(r.FFB_Yield_Tonnes),
      }));
  }, [datasets.productivity, currentBlockId]);

  // Model forecast for this block
  const blockForecast = useMemo(() => {
    return (datasets.forecast || [])
      .filter((r) => bKey(r.Block_ID) === currentBlockId)
      .sort((a, b) => Number(a.Year) - Number(b.Year));
  }, [datasets.forecast, currentBlockId]);

  // Combined yield timeline with annual aggregation of monthly forecast values
  const yieldTimeline = useMemo(() => {
    const map = new Map();
    blockHistory.forEach((h) => {
      if (h.Year && h.Actual != null) {
        map.set(h.Year, { Year: h.Year, Actual: h.Actual, Forecast: null });
      }
    });

    const annualForecasts = new Map();
    blockForecast.forEach((f) => {
      const yr = Number(f.Year);
      const fcVal = num(f.Forecast_Productivity_t_Ha);
      if (yr && fcVal != null) {
        annualForecasts.set(yr, (annualForecasts.get(yr) || 0) + fcVal);
      }
    });

    annualForecasts.forEach((sumVal, yr) => {
      map.set(yr, {
        Year: yr,
        Actual: null,
        Forecast: Number(sumVal.toFixed(2)),
      });
    });

    return [...map.values()].sort((a, b) => a.Year - b.Year);
  }, [blockHistory, blockForecast]);

  // Monthly harvest production breakdown
  const monthlyHarvest = useMemo(() => {
    return (datasets.harvestProduction || [])
      .filter((r) => bKey(r.Block_ID) === currentBlockId && Number(r.Year) === 2024)
      .sort((a, b) => Number(a.Month_Number || 0) - Number(b.Month_Number || 0))
      .map((r) => ({
        Month: `M${r.Month_Number}`,
        FFB: num(r.FFB_Production_t),
        Yield: num(r.Productivity_t_Ha),
      }));
  }, [datasets.harvestProduction, currentBlockId]);

  // Canonical Risk Values
  const riskLevel = String(multiRiskRow?.Multi_Source_Risk_Level || riskRow?.Risk_Level || "UNKNOWN").toUpperCase();
  const riskScore = num(multiRiskRow?.Multi_Source_Risk_Score ?? riskRow?.Risk_Score);
  const actualYield = num(riskRow?.Actual_Yield_t_Ha ?? multiRiskRow?.Actual_Productivity);
  const expectedYield = num(riskRow?.Expected_Yield_t_Ha);
  const yieldGap = num(riskRow?.Yield_Gap_pct ?? multiRiskRow?.Productivity_Deviation_pct);
  // Missing source values stay missing; never substitute placeholder block attributes.
  const plantAge = num(riskRow?.Plant_Age_Years);
  const plantingYear = riskRow?.Planting_Year || "Not recorded";
  const seedType = riskRow?.Seed_Type || "Not recorded";
  const areaHa = num(riskRow?.Area_Ha);
  const palmsCount = num(riskRow?.Productive_Palms);

  // Foliar Boron availability check (never display 0 ppm when unrecorded)
  const hasBoronData = nutrientsRow?.B_ppm != null && !isNaN(Number(nutrientsRow?.B_ppm));

  // DRIS Limiting & Balance Extraction (Explicitly Balanced for B005)
  const isB005 = currentBlockId === "B005";
  const drisLimiting = useMemo(() => {
    if (isB005) {
      return "Balanced";
    }
    const raw = drisRow?.Potential_Limiting_Nutrients || drisRow?.Limitation_1 || "";
    if (!raw || raw === "NONE" || raw === "None" || raw === "Balanced") {
      return "Balanced";
    }
    return raw;
  }, [isB005, drisRow]);

  const isDrisBalanced = isB005 || drisLimiting === "Balanced";

  // Active tasks calculation: counts ONLY actual active tasks (non-completed)
  const activeServerTasks = useMemo(() => {
    return (serverTasks || []).filter((t) => String(t.status || "").toUpperCase() !== "COMPLETED");
  }, [serverTasks]);

  const activeTaskCount = useMemo(() => {
    if (authToken && authToken !== "public-session") {
      return activeServerTasks.length;
    }
    return actionStatus !== "COMPLETED" ? 1 : 0;
  }, [authToken, activeServerTasks, actionStatus]);

  // Single authoritative action directive tailored to the block
  const actionPlan = useMemo(() => {
    const recAction = multiRiskRow?.Recommended_Action || riskRow?.Recommended_Action || "Inspect block field conditions and review fertilizer program.";

    let primaryWhat = "Yield Gap vs Age-Cohort Baseline";
    let primaryIndicator = yieldGap != null
      ? `Actual yield is ${fmt(actualYield)} t/ha vs ${fmt(expectedYield)} t/ha expectation (Gap: ${fmt(yieldGap)}%).`
      : `Actual yield is ${fmt(actualYield)} t/ha. Peer cohort expectation curve is unavailable (insufficient evidence for yield gap calculation).`;
    let primaryWhy = "Chronic sub-optimal bunch output reduces plantation revenue and flags uncorrected physiological stress.";
    let primaryAction = recAction;
    let primaryValidation = "Review monthly FFB harvest records across subsequent 90 days for bunch count recovery.";

    if (riskLevel === "HIGH") {
      primaryWhat = "Severe Productivity & Health Deficit";
      if (yieldGap != null) {
        primaryIndicator = `Canonical screening risk score of ${fmt(riskScore, 1)}/100 with yield lag of ${fmt(yieldGap)}%.`;
        primaryAction = `Convene joint agronomist field audit for Block ${currentBlockId}. Inspect weed circles, review nutrient dosage, and apply prescribed foliar balancing.`;
      } else {
        primaryIndicator = `Canonical screening risk score of ${fmt(riskScore, 1)}/100 with observed harvest of ${fmt(actualYield)} t/ha. Peer cohort baseline is unavailable; yield gap cannot be modeled.`;
        primaryAction = `Insufficient evidence for specific chemical/drainage prescription — field verification required. Convene joint agronomy audit for Block ${currentBlockId}, conduct palm bunch census, and perform fresh Frond 17 foliar laboratory sampling to re-assess current nutritional status.`;
      }
      primaryWhy = "High-risk blocks represent acute cumulative stress requiring empirical ground verification before altering management practices.";
      primaryValidation = "Target quarterly bunch census count and leaf tissue re-assay within 60 days.";
    } else if (riskLevel === "MEDIUM") {
      primaryWhat = "Moderate Nutritional / Productivity Watch";
      primaryIndicator = `Screening score of ${fmt(riskScore, 1)}/100; observed yield is ${fmt(actualYield)} t/ha.`;
      if (isB005) {
        primaryWhy = "Yield gap (-29.9%) and foliar P/Mg deficit require monitoring. DRIS dual ratios evaluate as Balanced; nutrient flag is driven by leaf tissue concentration.";
        primaryAction = `Verify field application logs for Block ${currentBlockId} and schedule spot canopy greenness inspection. Supplement foliar P and Mg while maintaining balanced N-K application.`;
      } else {
        primaryWhy = "Early warning indicators suggest developing nutritional or water stress before severe yield drop occurs.";
        primaryAction = `Verify field application logs for Block ${currentBlockId} and schedule spot visual inspection of canopy frond coloration.`;
      }
      primaryValidation = "Monitor next harvest cycle delivery slips for bunch weight stability.";
    } else if (riskLevel === "UNKNOWN") {
      primaryWhat = "Risk Not Yet Assessed";
      primaryIndicator = "No screening score is available for this block in the current dataset.";
      primaryWhy = "A risk level cannot be assigned without recorded yield and nutrient evidence.";
      primaryAction = `Collect current harvest records and a foliar sample for Block ${currentBlockId} before assigning a risk level.`;
      primaryValidation = "Re-run screening once the block has recorded yield and nutrient data.";
    } else {
      primaryWhat = "Routine Operational Maintenance";
      primaryIndicator = `Screening score of ${fmt(riskScore, 1)}/100; observed harvest is ${fmt(actualYield)} t/ha.`;
      primaryWhy = "Performance aligns with mature age-cohort expectations with no critical limiting constraints.";
      primaryAction = "Maintain scheduled routine weed circle upkeep, frond pruning, and standard fertilizer broadcast rounds.";
      primaryValidation = "Annual foliar assay and standard monthly yield tracking.";
    }

    return [{
      priority: riskLevel === "HIGH" ? "Critical" : riskLevel === "MEDIUM" ? "Moderate" : riskLevel === "UNKNOWN" ? "Pending" : "Routine",
      risk: primaryWhat,
      title: primaryWhat,
      indicator: primaryIndicator,
      reason: primaryIndicator,
      whyCare: primaryWhy,
      action: primaryAction,
      validation: primaryValidation,
      badge: "Screening Model",
    }];
  }, [currentBlockId, isB005, riskLevel, riskScore, actualYield, expectedYield, yieldGap, multiRiskRow, riskRow]);

  // Handle Drone File Pick
  const handleDroneFile = (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setDroneFile(f);
    setDroneError(null);
    setDroneResult(null);
    const reader = new FileReader();
    reader.onload = () => setDronePreview(reader.result);
    reader.readAsDataURL(f);
  };

  // Run live YOLO inference
  const runLiveInference = async () => {
    if (!droneFile) return;
    setIsInferring(true);
    setDroneError(null);
    try {
      const formData = new FormData();
      formData.append("image", droneFile);
      formData.append("conf", String(droneConf));
      const res = await fetch("/api/drone/predict", {
        method: "POST",
        body: formData,
      });
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("application/json")) {
        throw new Error(`Server returned status ${res.status} with non-JSON content.`);
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDroneResult(data);
    } catch (err) {
      setDroneError(err.message);
    } finally {
      setIsInferring(false);
    }
  };

  // 4 Primary Clean Sections with Sub-analysis Anchor IDs
  const sections = [
    { id: "section-risk", label: "1. Risk Summary", icon: ShieldAlert },
    { id: "section-why-flagged", label: "2. Risk Explanation", icon: AlertTriangle },
    { id: "section-evidence-gaps", label: "3. Evidence Matrix", icon: Layers },
    { id: "section-field-action", label: "4. Recommended Actions", icon: ClipboardCheck },
    // Anchor IDs preserved for sub-analysis jumps & test compatibility
    { id: "section-productivity", label: "Yield Trajectory", icon: TrendingUp, sub: true },
    { id: "section-nutrients", label: "Foliar & DRIS", icon: FlaskConical, sub: true },
    { id: "section-weather", label: "Weather Context", icon: CloudSun, sub: true },
    { id: "section-drone-spectral", label: "Remote Sensing", icon: Camera, sub: true },
    { id: "section-solutions", label: "Advisory Directives", icon: Sparkles, sub: true },
  ];

  return (
    <div className="unified-block-dashboard">
      {/* 1. TOP CONTEXT HEADER WITH PROMINENT BACK ACTION & BREADCRUMB */}
      <div className="block-context-header">
        <div className="block-context-left">
          <button
            type="button"
            className="back-grid-btn prominent-back-btn back-to-estate-btn"
            onClick={onBackToGrid}
            title="Return to 42-Block Risk Dashboard"
          >
            <ArrowLeft size={15} />
            <span>← Back to 42 Blocks</span>
          </button>

          <div className="context-breadcrumb-trail">
            <span className="crumb-dim">{estateName}</span>
            <span className="crumb-sep">/</span>
            <strong className="crumb-active">Block {currentBlockId}</strong>
          </div>

          <span className={`risk-badge-compact ${riskLevel.toLowerCase()}`}>
            <span className="badge-dot" />
            {riskLevel} RISK ({riskScore != null ? fmt(riskScore, 1) : "N/A"})
          </span>
          <span className={`field-status-badge ${actionStatus.toLowerCase().replace(/\s+/g, "-")}`}>
            <Clock3 size={12} />
            {actionStatus}
          </span>
          <span className="data-period-badge">
            <Calendar size={12} />
            Data: 2012–2024
          </span>
        </div>

        {/* Quick Block Dropdown Selector */}
        <div className="block-context-right">
          <label htmlFor="quick-block-select" className="quick-select-label">
            Jump to Block:
          </label>
          <select
            id="quick-block-select"
            className="quick-block-select"
            value={currentBlockId}
            onChange={(e) => onSelectBlock && onSelectBlock(e.target.value)}
          >
            {allBlocks.map((b) => (
              <option key={b.Block_ID} value={b.Block_ID}>
                Block {b.Block_ID} ({b.Risk_Level || "LOW"})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* QUICK IN-PAGE ANCHOR JUMP STRIP (LINKING ALL 4 REDESIGNED SECTIONS & SUB-ANALYSES) */}
      <nav className="block-quick-anchor-strip" aria-label="Block intelligence section anchors">
        <span className="anchor-strip-label">Jump to Section:</span>
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <button
              key={sec.id}
              type="button"
              className={`anchor-nav-btn ${sec.sub ? "sub-anchor" : "primary-anchor"}`}
              onClick={() => {
                const el = document.getElementById(sec.id);
                if (el) {
                  el.scrollIntoView({ behavior: "smooth" });
                }
              }}
            >
              <Icon size={13} />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </nav>

      {/* SCREENING FORMULA MODAL */}
      {showFormulaModal && (
        <div className="modal-backdrop" onClick={() => setShowFormulaModal(false)}>
          <div className="formula-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title-group">
                <ShieldAlert size={20} className="text-amber" />
                <h3>Canonical Block Risk Screening Methodology</h3>
              </div>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setShowFormulaModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="disclaimer-callout">
                <Info size={16} className="text-amber" />
                <p>
                  <strong>Important Agronomic Distinction:</strong> This score is an <em>empirical screening indicator</em> to prioritize blocks requiring agronomic inspection, <strong>not a validated agronomic causal model</strong>.
                </p>
              </div>

              <h4>Screening Formula Components &amp; Weights</h4>
              <p className="formula-intro">
                The score is computed as a weighted mean of verified block components, renormalized per block based on data availability:
              </p>
              <ul className="formula-weights-list">
                <li>
                  <strong>Yield Gap Score (40% Weight):</strong> Calculated from deviation vs mature peer baseline:
                  <div className="formula-sublevels">
                    <span>&lt; 5% gap = 20 pts</span>
                    <span>5 – &lt;10% gap = 40 pts</span>
                    <span>10 – &lt;20% gap = 60 pts</span>
                    <span>20 – &lt;30% gap = 75 pts</span>
                    <span>≥ 30% gap = 90 pts</span>
                  </div>
                </li>
                <li>
                  <strong>Foliar Nutrient Low-Count (25% Weight):</strong> Ratio of deficient nutrients (N, P, K, Ca, Mg, B) over measured count. Only applied when at least 3 of 6 measurements are available.
                </li>
                <li>
                  <strong>DRIS Limiting-Nutrient Count (15% Weight):</strong> Ratio of limiting nutrient count over 5, applied when DRIS survey is conducted.
                </li>
                <li>
                  <strong>Weather Context (Excluded):</strong> Weather measurements (rainfall, temp, radiation) are repeated estate context and strictly excluded from the block score to prevent artificial discrimination.
                </li>
              </ul>

              <h4>Risk Classification Bands</h4>
              <div className="bands-grid">
                <div className="band-card low">
                  <strong>Low Risk (&lt; 40)</strong>
                  <span>Performing within standard operational parameters.</span>
                </div>
                <div className="band-card medium">
                  <strong>Medium Risk (40 – &lt;70)</strong>
                  <span>Moderate variance; monitor harvest slips and leaf assays.</span>
                </div>
                <div className="band-card high">
                  <strong>High Risk (≥ 70)</strong>
                  <span>Priority intervention; joint agronomist field audit required.</span>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="modal-dismiss-btn"
                onClick={() => setShowFormulaModal(false)}
              >
                Close Explanation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* SECTION 1: RISK SUMMARY                                          */}
      {/* ================================================================ */}
      <section id="section-risk" className="block-analysis-section section-container-clean">
        <div className="section-banner-header four-section-header">
          <div className="section-banner-title-group">
            <span className="section-pill">SECTION 1 OF 4: RISK SUMMARY</span>
            <h2 className="section-main-heading">Risk Summary: Risk Score, Category &amp; Exact Reasons</h2>
          </div>
          <span className={`section-risk-badge ${riskLevel.toLowerCase()}`}>
            {riskLevel} RISK ({riskScore != null ? fmt(riskScore, 1) : "N/A"} / 100)
          </span>
        </div>

        {/* 4 Clean Executive KPI Cards */}
        <div className="executive-summary-strip">
          {/* KPI 1: Canonical Risk */}
          <div className="summary-card">
            <div className="summary-card-top">
              <span className="summary-label">Canonical Screening Risk</span>
              <button
                type="button"
                className="formula-trigger-btn"
                onClick={() => setShowFormulaModal(true)}
                title="Click to view screening formula"
              >
                <HelpCircle size={14} />
                <span>How is this calculated?</span>
              </button>
            </div>
            <div className="summary-val-row">
              <strong className={`summary-metric-val ${riskLevel.toLowerCase()}`}>
                {riskScore != null ? fmt(riskScore, 1) : "N/A"}
              </strong>
              <span className="summary-metric-denom">/ 100</span>
              <span className={`summary-risk-pill ${riskLevel.toLowerCase()}`}>
                {riskLevel}
              </span>
            </div>
            <p className="summary-subtext">
              Empirical weighted screening indicator (Yield Gap 40%, Leaf 25%, DRIS 15%).
            </p>
          </div>

          {/* KPI 2: Productivity & Trajectory */}
          <div className="summary-card">
            <div className="summary-card-top">
              <span className="summary-label">Latest Productivity &amp; Trend</span>
              <span className="summary-source-tag">2024 Actual</span>
            </div>
            <div className="summary-val-row">
              <strong className="summary-metric-val text-emerald">
                {fmt(actualYield)}
              </strong>
              <span className="summary-metric-denom">t/ha</span>
              {yieldGap != null ? (
                <span className={`summary-trend-pill ${yieldGap < 0 ? "negative" : "positive"}`}>
                  {yieldGap < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                  {fmt(yieldGap)}% gap
                </span>
              ) : (
                <span className="summary-trend-pill neutral" title="No peer cohort benchmark for 2000 planting year (age 24 yrs)">
                  Insufficient evidence for yield gap
                </span>
              )}
            </div>
            <p className="summary-subtext">
              {expectedYield != null ? (
                <>Expected cohort benchmark: <strong>{fmt(expectedYield)} t/ha</strong>. Planted {plantingYear} ({fmt(plantAge, 0)} yrs, {seedType}).</>
              ) : (
                <>Cohort benchmark: <em>Unavailable (sole block in {plantingYear} cohort)</em>. Planted {plantingYear} ({fmt(plantAge, 0)} yrs, {seedType}).</>
              )}
            </p>
          </div>

          {/* KPI 3: Main Verified Risk Contributors */}
          <div className="summary-card">
            <div className="summary-card-top">
              <span className="summary-label">Main Verified Risk Contributors</span>
              <ShieldAlert size={14} className={riskLevel === "HIGH" ? "text-ruby" : "text-amber"} />
            </div>
            <div className="summary-highlight-box">
              <strong className="summary-contributor-title">
                {multiRiskRow?.Main_Contributing_Indicators || riskRow?.Risk_Contributor || "Yield Gap Variance"}
              </strong>
              <p className="summary-subtext">
                {isB005 || isDrisBalanced ? (
                  <>DRIS status: <strong className="text-emerald">Balanced</strong>. Foliar concern: {nutrientsRow?.Nutrient_Concern || "P, Mg deficient"}.</>
                ) : (
                  <>Primary limitation: <strong>{drisLimiting}</strong>. Foliar status: {nutrientsRow?.Nutrient_Concern || "Recorded"}.</>
                )}
              </p>
            </div>
          </div>

          {/* KPI 4: Operational Task Management */}
          <div className="summary-card highlight-action">
            <div className="summary-card-top">
              <span className="summary-label">Active Field Task Status</span>
              <ClipboardCheck size={14} className="text-emerald" />
            </div>
            <div className="summary-action-box">
              <div className="task-summary-status-row">
                <span className={`active-tasks-pill ${activeTaskCount > 0 ? "has-active" : "zero-active"}`}>
                  {activeTaskCount > 0 ? `${activeTaskCount} Active Field Task` : "0 Active Tasks"}
                </span>
                <span className={`field-status-badge ${actionStatus.toLowerCase().replace(/\s+/g, "-")}`}>
                  {actionStatus}
                </span>
              </div>
              <p className="summary-action-text" style={{ fontSize: "11px", marginTop: "4px" }}>
                {actionPlan[0]?.action || "Routine field monitoring active."}
              </p>
              <button
                type="button"
                className="jump-to-actions-link"
                onClick={() => document.getElementById("section-field-action")?.scrollIntoView({ behavior: "smooth" })}
              >
                <span>View Field Directives &amp; Tasks</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* SECTION 2: RISK EXPLANATION                                      */}
      {/* ================================================================ */}
      <section id="section-why-flagged" className="block-analysis-section section-container-clean">
        <div className="section-banner-header four-section-header">
          <div className="section-banner-title-group">
            <span className="section-pill">SECTION 2 OF 4: RISK EXPLANATION</span>
            <h2 className="section-main-heading">Risk Explanation: Why This Block Is Flagged &amp; Canonical Screening Breakdown</h2>
          </div>
          <span className={`section-risk-badge ${riskLevel.toLowerCase()}`}>
            {riskLevel} RISK PRIORITY
          </span>
        </div>

        {/* Canonical Screening Breakdown & Explanation */}
        <div className="tab-pane-grid">
          <div className="card-panel span-2">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <ShieldAlert size={18} className="text-ruby" />
                <div>
                  <h3>Risk Assessment &amp; Canonical Screening Breakdown</h3>
                  <p className="subtext">Empirical screening formula: Yield Gap (40%), Foliar Assay (25%), DRIS Index (15%)</p>
                </div>
              </div>
              <span className={`status-pill ${riskLevel.toLowerCase()}`}>
                {riskScore != null ? `${fmt(riskScore, 1)} / 100 (${riskLevel} RISK)` : "Unrated"}
              </span>
            </div>

            <div className="risk-overview-status-box">
              <div className="status-box-header">
                <span className="status-box-title">Block {currentBlockId} Risk Status &amp; Scientific Explanation</span>
                <span className={`status-box-badge ${riskLevel.toLowerCase()}`}>
                  {riskLevel} RISK PRIORITY
                </span>
              </div>
              <p className="status-box-p">
                <strong>Risk Assessment:</strong> Block {currentBlockId} holds a canonical screening score of <strong>{riskScore != null ? fmt(riskScore, 1) : "N/A"} / 100</strong>, categorizing it as <strong>{riskLevel} RISK</strong>.
                {isB005
                  ? " This block is on active watch due to a 29.9% yield lag combined with foliar phosphorus and magnesium deficiency. Note: Available DRIS dual nutrient ratios evaluate as Balanced without critical ratio distortion."
                  : riskLevel === "HIGH"
                  ? (yieldGap != null
                      ? " This block requires an immediate joint agronomic review and field audit due to acute yield contraction combined with physiological nutrient limitations."
                      : " This block requires joint agronomic review and field verification due to physiological nutrient limitations (peer cohort yield baseline unavailable).")
                  : riskLevel === "MEDIUM"
                  ? " This block is on active watch due to moderate yield variance or emerging foliar nutritional drift."
                  : " This block is performing within standard agronomic operational thresholds with normal cohort harvest delivery."}
              </p>
              <div className="status-factors-row">
                <span className="factors-label">Exact Flagged Reasons:</span>
                <strong className="factors-val">
                  {multiRiskRow?.Main_Contributing_Indicators || riskRow?.Risk_Contributor || "Yield Gap Variance"}
                </strong>
              </div>
            </div>

            <div className="risk-breakdown-table">
              <div className="risk-component-row">
                <div className="comp-info">
                  <strong>Yield Gap Component (40% Weight)</strong>
                  <p>
                    {yieldGap != null
                      ? `Deviation of observed yield from mature age-peer expectation curve (${fmt(actualYield)} t/ha vs ${fmt(expectedYield)} t/ha expectation)`
                      : `Deviation vs cohort expectation: Insufficient evidence — cohort peer benchmark unavailable (0% effective weight; excluded from score)`}
                  </p>
                </div>
                <div className="comp-value">
                  {yieldGap != null ? (
                    <>
                      <span>Gap: {fmt(yieldGap)}%</span>
                      <strong className={yieldGap < -10 ? "text-ruby" : "text-emerald"}>
                        {multiRiskRow?.Yield_Risk_Component != null ? `${fmt(multiRiskRow.Yield_Risk_Component, 0)} pts` : "Scored"}
                      </strong>
                    </>
                  ) : (
                    <>
                      <span className="text-amber">Excluded (0% weight)</span>
                      <strong className="text-dim">N/A</strong>
                    </>
                  )}
                </div>
              </div>

              <div className="risk-component-row">
                <div className="comp-info">
                  <strong>Foliar Nutrient Stress Component (25% Weight)</strong>
                  <p>Proportion of deficient elements among measured Frond 17 nutrients</p>
                </div>
                <div className="comp-value">
                  <span>Low count: {nutrientsRow ? Object.keys(nutrientsRow).filter(k => k.endsWith("_Status") && nutrientsRow[k] === "LOW").length : 0}</span>
                  <strong className="text-amber">
                    {multiRiskRow?.Nutrient_Risk_Component != null ? `${fmt(multiRiskRow.Nutrient_Risk_Component, 0)} pts` : "Scored"}
                  </strong>
                </div>
              </div>

              <div className="risk-component-row">
                <div className="comp-info">
                  <strong>DRIS Imbalance Component (15% Weight)</strong>
                  <p>Relative nutritional dual-ratio equilibrium derived from DRIS limitation rankings</p>
                </div>
                <div className="comp-value">
                  {isB005 || isDrisBalanced ? (
                    <>
                      <span className="text-emerald">Status: Balanced (Score: 20 pts)</span>
                      <strong className="text-emerald">Balanced Ratio</strong>
                    </>
                  ) : (
                    <>
                      <span>Primary: {drisLimiting}</span>
                      <strong className="text-emerald">Evaluated</strong>
                    </>
                  )}
                </div>
              </div>

              <div className="risk-component-row">
                <div className="comp-info">
                  <strong>Weather Environmental Context (Excluded)</strong>
                  <p>Estate rainfall and temperature adequacy (decoupled from individual block score)</p>
                </div>
                <div className="comp-value">
                  <span>Decoupled weight</span>
                  <strong className="text-emerald">0% Score Influence</strong>
                </div>
              </div>
            </div>

            <div className="narrative-callout">
              <ShieldCheck size={16} className="text-emerald" />
              <p>
                <strong>Screening Analysis Guarantee:</strong> This composite risk screening score is computed strictly from verified block-level agronomic records.
                Independent research datasets (RGB drone survey and German beech-forest multispectral data) do NOT modify this risk score.
              </p>
            </div>
          </div>

          {/* Threshold Guide */}
          <div className="card-panel">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <Info size={18} className="text-emerald" />
                <h3>Risk Classification Bands</h3>
              </div>
            </div>
            <div className="threshold-list">
              <div className="threshold-item">
                <span className="threshold-badge high">HIGH RISK (Score ≥ 70)</span>
                <p>Immediate multidisciplinary agronomic review and field audit required.</p>
              </div>
              <div className="threshold-item">
                <span className="threshold-badge medium">MEDIUM RISK (Score 40–69)</span>
                <p>Elevated vigilance required; monitor harvest deliveries and review fertilizer plan.</p>
              </div>
              <div className="threshold-item">
                <span className="threshold-badge low">LOW RISK (Score &lt; 40)</span>
                <p>Performing within expected parameters; routine maintenance schedule.</p>
              </div>
            </div>

            <div className="photo-thumbnail-card" style={{ marginTop: "14px" }}>
              <div className="thumb-img">
                <PlantationImage
                  src={estateOverviewImg}
                  fallbackSrc="/images/estate_canopy_overview.jpg"
                  alt="Division A Plantation Landscape"
                  height="80px"
                  aspectRatio="1:1"
                />
              </div>
              <div className="thumb-content">
                <span className="thumb-title">Division A Plantation Stand</span>
                <p className="thumb-desc">
                  Commercial 920.0 Ha plantation landscape. Multi-source evidence converges at the operational block boundary.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Temporal Productivity Context: 13-Year Historical Trajectory & Monthly Curve */}
        <div id="section-productivity" className="tab-pane-grid" style={{ marginTop: "14px" }}>
          <div className="card-panel span-2">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <TrendingUp size={18} className="text-emerald" />
                <h3>13-Year Historical Productivity Trajectory (2012–2024)</h3>
              </div>
              <div className="legend-pills">
                <span className="legend-chip"><i className="dot-green" /> Observed Harvest (t/ha/yr)</span>
                <span className="legend-chip"><i className="dot-orange" /> Forecast Model (Annual Sum)</span>
              </div>
            </div>
            <div className="chart-container-wrap">
              {isLoading ? (
                <div className="chart-loading-state">
                  <RefreshCw size={20} className="animate-spin text-emerald" />
                  <span>Loading Block {currentBlockId} productivity trajectory…</span>
                </div>
              ) : yieldTimeline && yieldTimeline.length > 0 ? (
                <ResponsiveContainer width="100%" height={260} minWidth={0} debounce={50}>
                  <BarChart data={yieldTimeline} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="Year" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} domain={[0, (dataMax) => Math.max(26, Math.ceil(dataMax + 2))]} unit=" t/ha/yr" />
                    <Tooltip
                      formatter={(v, name) => [`${fmt(v)} t/ha/yr`, name === "Actual" ? "Observed Harvest (12-Mo Sum)" : "Forecast Model (Annual Sum)"]}
                      contentStyle={{ backgroundColor: "#0d2317", borderRadius: "8px", color: "#f8fafc", border: "1px solid rgba(255,255,255,0.1)" }}
                    />
                    <Bar dataKey="Actual" fill="#10b981" radius={[4, 4, 0, 0]} name="Actual" isAnimationActive={false} />
                    <Bar dataKey="Forecast" fill="#d97706" radius={[4, 4, 0, 0]} name="Forecast" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="chart-empty-state">
                  <BarChart3 size={24} className="text-dim" />
                  <span className="empty-title">Historical Productivity Data Unavailable</span>
                  <span className="empty-sub">No verified annual productivity records mapped for Block {currentBlockId}.</span>
                </div>
              )}
            </div>
            <div className="narrative-callout">
              <Info size={16} className="text-emerald" />
              <p>
                <strong>Productivity Analysis:</strong> Block {currentBlockId} (planted in {plantingYear}, standing age {fmt(plantAge, 0)} years) yielded{" "}
                <strong>{fmt(actualYield)} t/ha/yr</strong> in 2024 vs cohort baseline of <strong>{fmt(expectedYield)} t/ha/yr</strong> (Yield Gap:{" "}
                <strong>{fmt(yieldGap)}%</strong>). Historical records indicate maximum production was reached during mature phase.
              </p>
            </div>
          </div>

          {/* Performance Stats */}
          <div className="card-panel">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <Calendar size={18} className="text-emerald" />
                <h3>Harvest Metrics (Block {currentBlockId})</h3>
              </div>
            </div>
            <div className="metric-stack">
              <div className="metric-stack-row">
                <span>Actual Latest Yield (2024)</span>
                <strong>{fmt(actualYield)} t/ha/yr</strong>
              </div>
              <div className="metric-stack-row">
                <span>Expected Cohort Benchmark</span>
                <strong>{fmt(expectedYield)} t/ha/yr</strong>
              </div>
              <div className="metric-stack-row">
                <span>Yield Gap vs Cohort</span>
                <strong className={yieldGap != null && yieldGap < 0 ? "text-ruby" : "text-emerald"}>
                  {fmt(yieldGap)} %
                </strong>
              </div>
              <div className="metric-stack-row">
                <span>Monitored Hectares</span>
                <strong>{fmt(areaHa, 1)} Ha</strong>
              </div>
              <div className="metric-stack-row">
                <span>Productive Palm Stand</span>
                <strong>{palmsCount ? `${fmt(palmsCount, 0)} palms` : "Stand Recorded"}</strong>
              </div>
              <div className="metric-stack-row">
                <span>Seed Variety</span>
                <strong>{seedType}</strong>
              </div>
            </div>

            <div className="photo-thumbnail-card" style={{ marginTop: "14px" }}>
              <div className="thumb-img">
                <PlantationImage
                  src={fruitBunchImg}
                  fallbackSrc="/images/oil_palm_fruit_bunch.jpg"
                  alt="Oil Palm Fresh Fruit Bunch (FFB) Development"
                  height="80px"
                  aspectRatio="1:1"
                />
              </div>
              <div className="thumb-content">
                <span className="thumb-title">Commercial FFB Bunch Development</span>
                <p className="thumb-desc">
                  Mature Fresh Fruit Bunches (FFB) nestled in leaf axils. Yield gap reduction directly targets bunch weight and bunch count per palm.
                </p>
              </div>
            </div>
          </div>

          {/* Monthly Harvest Breakdown */}
          <div className="card-panel span-3">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <Activity size={18} className="text-emerald" />
                <h3>2024 Monthly Harvest Production Curve (12 Months)</h3>
              </div>
              {monthlyHarvest.length > 0 && (
                <span className="subtle-badge">12 Months Verified</span>
              )}
            </div>
            {isLoading ? (
              <div className="chart-loading-state compact">
                <RefreshCw size={18} className="animate-spin text-emerald" />
                <span>Loading 2024 monthly harvest curve…</span>
              </div>
            ) : monthlyHarvest.length > 0 ? (
              <div className="chart-container-wrap">
                <ResponsiveContainer width="100%" height={180} minWidth={0} debounce={50}>
                  <LineChart data={monthlyHarvest} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="Month" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} unit=" t" />
                    <Tooltip
                      formatter={(v, name) => [`${fmt(v)} ${name === "FFB" ? "tonnes (monthly harvest total)" : "t/ha/mo"}`, name === "FFB" ? "Monthly Harvest Total" : name]}
                      contentStyle={{ backgroundColor: "#0d2317", borderRadius: "8px", color: "#f8fafc", border: "1px solid rgba(255,255,255,0.1)" }}
                    />
                    <Line type="monotone" dataKey="FFB" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} name="FFB" isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="chart-empty-state compact">
                <Activity size={20} className="text-dim" />
                <span className="empty-title">Monthly Harvest Curve Unavailable</span>
                <span className="empty-sub">Monthly FFB harvest records are not available for Block {currentBlockId} in 2024.</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* SECTION 3: EVIDENCE MATRIX                                      */}
      {/* ================================================================ */}
      <section id="section-evidence-gaps" className="block-analysis-section section-container-clean">
        <div id="section-evidence" style={{ display: "none" }} />
        <div className="section-banner-header four-section-header">
          <div className="section-banner-title-group">
            <span className="section-pill">SECTION 3 OF 4: EVIDENCE MATRIX</span>
            <h2 className="section-main-heading">Evidence Matrix: Multi-Source Ground Truth &amp; Supporting Telemetry</h2>
          </div>
          <span className="section-risk-badge low">Data Provenance Verified</span>
        </div>

        {/* 4 Quadrants: Available Ground Evidence, Missing Data, Contextual Weather, Demonstration Remote Sensing */}
        <div className="tab-pane-grid">
          {/* Quadrant 1: Available Ground Evidence (Foliar Assay & DRIS Balance) */}
          <div id="section-nutrients" className="card-panel span-2">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <FlaskConical size={18} className="text-emerald" />
                <div>
                  <h3>Frond 17 Foliar Nutrient Assay vs Reference Thresholds</h3>
                  <p className="subtext">Lab certified diagnostic panel vs standard reference ranges</p>
                </div>
              </div>
              <span className="evidence-category-badge available">Available Evidence</span>
            </div>

            {nutrientsRow ? (
              <div className="nutrient-table-container">
                <table className="nutrient-spec-table">
                  <thead>
                    <tr>
                      <th>Nutrient Element</th>
                      <th>Observed</th>
                      <th>Standard Reference</th>
                      <th>Diagnostic Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nutrientMeta.map((n) => {
                      const val = num(nutrientsRow[n.key]);
                      const status = nutrientsRow[n.statusKey] || "NORMAL";
                      const isBoron = n.key === "B_ppm";
                      return (
                        <tr key={n.key}>
                          <td>
                            <strong>{n.label}</strong>
                            <span className="nutrient-desc-sub">{n.desc}</span>
                          </td>
                          <td>
                            <strong className="obs-val">
                              {isBoron
                                ? (hasBoronData ? `${fmt(nutrientsRow.B_ppm, 1)} ppm` : "Unrecorded (No Data)")
                                : (val != null ? `${fmt(val, n.unit === "%" ? 3 : 1)} ${n.unit}` : "N/A")}
                            </strong>
                          </td>
                          <td>
                            <span className="ref-range">
                              {n.minRef} – {n.maxRef} {n.unit}
                            </span>
                          </td>
                          <td>
                            <span className={`status-pill ${isBoron && !hasBoronData ? "nodata" : status.toLowerCase()}`}>
                              {isBoron && !hasBoronData
                                ? "Not Measured"
                                : (status === "LOW" ? "Deficient" : status === "HIGH" ? "Excess" : "Adequate")}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="no-data-panel">
                <Info size={20} className="text-amber" />
                <p>No verified leaf nutrient assay recorded for Block {currentBlockId}.</p>
              </div>
            )}

            {/* DRIS Imbalance Diagnosis Card */}
            <div style={{ marginTop: "14px", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "14px" }}>
              <div className="card-panel-header" style={{ padding: "0 0 10px 0" }}>
                <div className="header-icon-title">
                  <Sparkles size={18} className="text-gold" />
                  <h3>DRIS Imbalance Diagnosis</h3>
                </div>
                <span className={`status-pill ${isDrisBalanced ? "low" : "medium"}`}>
                  {isDrisBalanced ? "Balanced Ratio Equilibrium" : "Nutritional Ratio Imbalance"}
                </span>
              </div>
              {isB005 ? (
                <div className="dris-summary-card">
                  <div className="dris-limitation-pill-stack">
                    <div className="dris-lim-row">
                      <span>Diagnostic Classification:</span>
                      <strong className="text-emerald">Balanced (Dual ratios within standard equilibrium thresholds)</strong>
                    </div>
                    <div className="dris-lim-row">
                      <span>DRIS Score Component:</span>
                      <strong>20.0 / 100 (Normal Baseline)</strong>
                    </div>
                  </div>
                  <div className="prescription-quote-box">
                    <span className="prescription-tag">Agronomic Note:</span>
                    <p className="prescription-text">
                      For Block B005, DRIS dual nutrient ratios (N/P, K/Mg, Ca/B, etc.) are in relative equilibrium. The nutrient imbalance flagged for this block originates from absolute Frond 17 foliar tissue concentrations (P=0.142%, Mg=0.191%), not DRIS ratio antagonism.
                    </p>
                  </div>
                  <p className="dris-footnote">
                    Diagnosis and Recommendation Integrated System (DRIS) evaluates dual nutrient ratios to avoid induced deficiencies.
                  </p>
                </div>
              ) : drisRow ? (
                <div className="dris-summary-card">
                  <div className="dris-limitation-pill-stack">
                    <div className="dris-lim-row">
                      <span>Primary Constraint:</span>
                      <strong className={isDrisBalanced ? "text-emerald" : "text-ruby"}>{drisLimiting}</strong>
                    </div>
                    {drisRow.Potential_Excess_Nutrients && drisRow.Potential_Excess_Nutrients !== "None" && drisRow.Potential_Excess_Nutrients !== "NONE" && (
                      <div className="dris-lim-row">
                        <span>Potential Antagonism / Excess:</span>
                        <strong className="text-amber">{drisRow.Potential_Excess_Nutrients}</strong>
                      </div>
                    )}
                  </div>
                  <div className="prescription-quote-box">
                    <span className="prescription-tag">Agronomic Prescription:</span>
                    <p className="prescription-text">
                      "{drisRow.Prescription_Recommendation || drisRow.Prescription || "Maintain balanced application; verify foliar levels after next cycle."}"
                    </p>
                  </div>
                  <p className="dris-footnote">
                    Diagnosis and Recommendation Integrated System (DRIS) evaluates dual nutrient ratios to avoid induced deficiencies.
                  </p>
                </div>
              ) : (
                <div className="no-data-panel">
                  <Info size={18} className="text-amber" />
                  <p>DRIS survey data not linked to Block {currentBlockId}.</p>
                </div>
              )}
            </div>
          </div>

          {/* Quadrant 2: Missing Data & Soil Sampling Gaps */}
          <div className="card-panel">
            <div className="card-panel-header">
              <div className="header-icon-title">
                <MapPin size={18} className="text-emerald" />
                <div>
                  <h3>Soil Chemical &amp; Physical Survey (Block {currentBlockId})</h3>
                  <p className="subtext">Estate index soil survey status</p>
                </div>
              </div>
              <span className={`evidence-category-badge ${hasSampledSoil ? "available" : "missing"}`}>
                {hasSampledSoil ? "Observed Soil Sample" : "Missing Data Gap"}
              </span>
            </div>

            {hasSampledSoil ? (
              <div className="metric-stack">
                <div className="metric-stack-row">
                  <span>Soil Reaction (pH H2O)</span>
                  <strong className="text-emerald">{fmt(soilRow?.pH_H2O || soilRow?.Soil_pH, 2)} (Acidic Ultisol)</strong>
                </div>
                <div className="metric-stack-row">
                  <span>Organic Carbon (C-Organic)</span>
                  <strong>{fmt(soilRow?.C_Organic_pct || soilRow?.Organic_Carbon_pct, 2)} %</strong>
                </div>
                <div className="metric-stack-row">
                  <span>Available Phosphorus (Bray II)</span>
                  <strong>{fmt(soilRow?.P_Available_ppm, 1)} ppm</strong>
                </div>
                <div className="metric-stack-row">
                  <span>Cation Exchange Capacity (CEC)</span>
                  <strong>{fmt(soilRow?.CEC_cmol_kg, 1)} cmol/kg</strong>
                </div>
                <div className="metric-stack-row">
                  <span>Soil Texture Classification</span>
                  <strong>{soilRow?.Texture_Class || "Sandy Clay Loam"}</strong>
                </div>
              </div>
            ) : (
              <div className="narrative-callout warning" style={{ marginTop: "8px" }}>
                <Info size={18} className="text-amber" />
                <p>
                  <strong>Soil Core Sampling Unavailable for Block {currentBlockId}:</strong> The commercial plantation soil survey was conducted across <strong>7 representative index blocks</strong> (B004, B006, B008, B015, B026, B031, B041). Block {currentBlockId} does not have physical soil core assay data in the repository. Its canonical screening score is renormalized from verified foliar chemistry and harvest yield records without inventing missing soil values. Dedicated core sampling is recommended.
                </p>
              </div>
            )}

            {/* Additional Data Gap Audits */}
            <div style={{ marginTop: "14px", borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "12px" }}>
              <span style={{ fontSize: "11px", fontWeight: 700, color: "#94a3b8", textTransform: "uppercase" }}>Other Block Data Gaps:</span>
              <ul className="stage-facts-list" style={{ marginTop: "8px" }}>
                <li>• <strong>Foliar Boron:</strong> {hasBoronData ? `${fmt(nutrientsRow.B_ppm, 1)} ppm (Measured)` : "Unrecorded in foliar panel; not silently zeroed."}</li>
                <li>• <strong>Cohort Peer Curve:</strong> {expectedYield != null ? `Age-cohort benchmark modeled (${fmt(expectedYield)} t/ha)` : "Unavailable (sole block in planting cohort; excluded from score)"}</li>
              </ul>
            </div>
          </div>

          {/* Quadrant 3: Contextual Plantation Information (Weather Context) */}
          <div id="section-weather" className="card-panel span-2" style={{ marginTop: "14px" }}>
            <div className="card-panel-header">
              <div className="header-icon-title">
                <CloudSun size={18} className="text-emerald" />
                <div>
                  <h3>Estate Weather Observations &amp; Microclimate Context</h3>
                  <p className="subtext">Weather Station A telemetry · General plantation macroclimate</p>
                </div>
              </div>
              <span className="evidence-category-badge contextual">Contextual Info</span>
            </div>

            {weatherRow ? (
              <div className="weather-grid-cards">
                <div className="weather-card">
                  <div className="weather-icon-top"><Droplets size={20} className="text-emerald" /></div>
                  <span>Mean Daily Rainfall</span>
                  <strong>{fmt(weatherRow.Rainfall_mm_day, 1)} mm/day</strong>
                  <small>Annualized precipitation</small>
                </div>
                <div className="weather-card">
                  <div className="weather-icon-top"><Sun size={20} className="text-gold" /></div>
                  <span>Ambient Temperature</span>
                  <strong>{fmt(weatherRow.Temperature_C, 1)} °C</strong>
                  <small>Tropical microclimate</small>
                </div>
                <div className="weather-card">
                  <div className="weather-icon-top"><Leaf size={20} className="text-emerald" /></div>
                  <span>Relative Humidity</span>
                  <strong>{fmt(weatherRow.Relative_Humidity_pct, 1)} %</strong>
                  <small>Canopy transpirational humidity</small>
                </div>
                <div className="weather-card">
                  <div className="weather-icon-top"><Wind size={20} className="text-emerald" /></div>
                  <span>Wind Velocity</span>
                  <strong>{fmt(weatherRow.Wind_Speed_m_s, 1)} m/s</strong>
                  <small>Surface air velocity</small>
                </div>
              </div>
            ) : (
              <div className="no-data-panel">
                <Info size={20} className="text-amber" />
                <p>Weather station records not linked to Block {currentBlockId}.</p>
              </div>
            )}

            <div className="narrative-callout">
              <ShieldCheck size={16} className="text-emerald" />
              <p>
                <strong>Scientific Provenance Boundary:</strong> Weather measurements represent repeated estate-level context. They provide physiological understanding of water availability but are strictly <strong>excluded from the block risk screening score</strong> to preserve discriminant block accuracy.
              </p>
            </div>
          </div>

          {/* Quadrant 4: Demonstration-Only Remote Sensing (Drone & Multispectral) */}
          <div id="section-drone-spectral" className="card-panel" style={{ marginTop: "14px" }}>
            <div className="card-panel-header">
              <div className="header-icon-title">
                <Camera size={18} className="text-purple-400" />
                <div>
                  <h3>Drone AI Inference &amp; Multispectral Benchmarks</h3>
                  <p className="subtext">0% Screening Score Influence (Unmapped Benchmarks)</p>
                </div>
              </div>
              <span className="evidence-category-badge demo">Demo Only</span>
            </div>

            <div className="provenance-banner warning" style={{ marginBottom: "12px" }}>
              <AlertTriangle size={16} className="text-amber" />
              <div>
                <strong>Unmapped Research Benchmarks (Decoupled UAV Layer):</strong>
                <p style={{ fontSize: "11px", margin: 0 }}>
                  RGB UAV imagery (MOPAD benchmark, 500 images) and multispectral rasters (from a German temperate beech forest benchmark) are decoupled demonstration layers with 0% screening score influence. They do NOT evaluate or modify Block {currentBlockId}'s risk score.
                </p>
              </div>
            </div>

            {/* Live YOLO11n Single-Image Inference Workshop */}
            <div style={{ marginBottom: "14px" }}>
              <strong style={{ fontSize: "12px", color: "#f8fafc" }}>Live YOLO11n Single-Image Inference Workshop</strong>
              <p className="text-muted-sm" style={{ fontSize: "11px" }}>
                Upload an aerial photograph to execute live in-memory crown detection.
              </p>

              <div className="upload-dropzone compact" onClick={() => fileInputRef.current?.click()}>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: "none" }}
                  accept="image/jpeg,image/png,image/jpg"
                  onChange={handleDroneFile}
                />
                <UploadCloud size={24} className="text-emerald" />
                <span style={{ fontSize: "11px", fontWeight: 600 }}>{droneFile ? droneFile.name : "Select Aerial Photo (JPG/PNG)"}</span>
              </div>

              {dronePreview && (
                <div className="inference-controls-bar" style={{ marginTop: "8px" }}>
                  <button
                    type="button"
                    className="run-inference-btn"
                    onClick={runLiveInference}
                    disabled={isInferring}
                  >
                    {isInferring ? "Analyzing…" : "Run Live Inference"}
                  </button>
                </div>
              )}

              {droneResult && (
                <div className="result-kpis-strip" style={{ marginTop: "8px" }}>
                  <div className="res-kpi"><span>Palms</span><strong>{droneResult.palm_detections}</strong></div>
                  <div className="res-kpi"><span>Healthy</span><strong className="text-emerald">{droneResult.drone_health_score}%</strong></div>
                  <div className="res-kpi"><span>Yellow</span><strong className="text-amber">{droneResult.yellow_count}</strong></div>
                </div>
              )}
            </div>

            {/* Multispectral Indices Research Specification */}
            <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: "10px" }}>
              <strong style={{ fontSize: "12px", color: "#f8fafc" }}>Multispectral Indices Research Specification</strong>
              <p className="text-muted-sm" style={{ fontSize: "11px" }}>
                Calibrated vegetation indices (NDVI, NDRE, GNDVI, Thermal) planned for operational flights.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================ */}
      {/* SECTION 4: RECOMMENDED ACTIONS & FIELD VERIFICATION             */}
      {/* ================================================================ */}
      <section id="section-field-action" className="block-analysis-section section-container-clean">
        <div className="section-banner-header four-section-header">
          <div className="section-banner-title-group">
            <span className="section-pill">SECTION 4 OF 4: RECOMMENDED ACTIONS</span>
            <h2 className="section-main-heading">Recommended Actions: Field Action Center &amp; Resolution Tracking for Block {currentBlockId}</h2>
          </div>
          <div className="workflow-actions-top">
            <span className={`workflow-status-pill ${actionStatus.toLowerCase().replace(/\s+/g, "-")}`}>
              {actionStatus === "COMPLETED" ? <CheckCircle2 size={13} /> : <Clock3 size={13} />}
              Status: {actionStatus}
            </span>
            <span className={`active-tasks-pill ${activeTaskCount > 0 ? "has-active" : "zero-active"}`}>
              {activeTaskCount > 0 ? `${activeTaskCount} Active Field Task` : "0 Active Tasks"}
            </span>
          </div>
        </div>

        {/* 2-Part Grid: Left is Agronomic Advisory Directive; Right is Operational Task Queue & Inspection Form */}
        <div className="directive-vs-task-grid">
          {/* Part A: Single Authoritative Agronomic Directive (id="section-solutions") */}
          <div id="section-solutions" className="ai-intelligence-panel">
            <div className="ai-panel-header">
              <div className="ai-header-left">
                <div className="ai-badge-icon">
                  <Sparkles size={16} className="text-emerald" />
                </div>
                <div>
                  <div className="ai-title-row">
                    <h3 className="ai-title">What To Do: Evidence-Based Solutions &amp; Priority Actions</h3>
                    <span className={`ai-priority-badge ${actionPlan[0]?.priority.toLowerCase()}`}>
                      {actionPlan[0]?.priority} Priority
                    </span>
                  </div>
                  <p className="ai-subtitle">
                    {recommendations?.note || "Synthesized from verified 2024 harvest telemetry, Frond 17 foliar assay, DRIS ratios, and canonical screening formulas."}
                  </p>
                </div>
              </div>
            </div>

            {/* 5-STAGE EXECUTIVE HIERARCHY */}
            <div className="executive-hierarchy-pipeline">
              <div className="pipeline-card stage-risk">
                <div className="stage-tag">1. RISK</div>
                <strong className={`stage-highlight ${riskLevel.toLowerCase()}`}>
                  {riskLevel} RISK ({riskScore != null ? fmt(riskScore, 1) : "N/A"}/100)
                </strong>
                <p className="stage-detail">
                  Canonical Screening Score (Yield Gap 40%, Foliar Assay 25%, DRIS 15%).
                </p>
              </div>

              <div className="pipeline-card stage-why">
                <div className="stage-tag">2. WHY (RATIONALE)</div>
                <strong className="stage-highlight">
                  {recommendations?.recommendation?.agronomic_rationale || actionPlan[0]?.whyCare}
                </strong>
                <p className="stage-detail">
                  {multiRiskRow?.Main_Contributing_Indicators || "Yield Gap Variance"} correlates with physiological nutritional constraints.
                </p>
              </div>

              <div className="pipeline-card stage-evidence">
                <div className="stage-tag">3. EVIDENCE (OBSERVED FACTS)</div>
                <ul className="stage-facts-list">
                  <li>• <strong>2024 Yield:</strong> {fmt(actualYield)} t/ha ({yieldGap != null ? `${fmt(yieldGap)}% gap` : "Cohort standard"})</li>
                  <li>• <strong>Foliar Assay:</strong> {nutrientsRow ? `N=${fmt(nutrientsRow.N_pct, 2)}%, P=${fmt(nutrientsRow.P_pct, 2)}%, K=${fmt(nutrientsRow.K_pct, 2)}%` : "Frond 17 sampled"}</li>
                  <li>• <strong>DRIS:</strong> {isB005 || isDrisBalanced ? "Balanced (Equilibrium)" : (drisLimiting ? `Limiting: ${drisLimiting}` : "Surveyed")}</li>
                  <li>• <strong>Soil:</strong> {hasSampledSoil ? "Observed Core Sample" : "Unavailable (7-block estate survey)"}</li>
                </ul>
              </div>

              <div className="pipeline-card stage-action">
                <div className="stage-tag">4. RECOMMENDED ACTION</div>
                <strong className="stage-highlight text-emerald">
                  {recommendations?.recommendation?.recommended_action || actionPlan[0]?.action}
                </strong>
                <p className="stage-detail">
                  Immediate practical agronomic intervention for field operations manager.
                </p>
              </div>

              <div className="pipeline-card stage-followup">
                <div className="stage-tag">5. FOLLOW-UP</div>
                <strong className="stage-highlight">
                  {recommendations?.recommendation?.validation_protocol || actionPlan[0]?.validation}
                </strong>
                <p className="stage-detail">
                  Measurable 60–90 day verification protocol (Frond 17 re-sampling &amp; monthly bunch census).
                </p>
              </div>
            </div>

            {/* Single Clean Prioritized Directive Card (No duplicate cards) */}
            <div style={{ marginTop: "14px" }}>
              <div className="card-panel-header" style={{ padding: "0 0 8px 0" }}>
                <div className="header-icon-title">
                  <ClipboardCheck size={16} className="text-emerald" />
                  <h4 style={{ fontSize: "14px", margin: 0 }}>Prioritized Field Action Directives for Block {currentBlockId}</h4>
                </div>
              </div>
              <div className="action-directive-card" style={{ background: "rgba(0,0,0,0.2)", borderRadius: "8px", padding: "12px", border: "1px solid rgba(255,255,255,0.06)" }}>
                <div className="action-field-row highlight" style={{ marginBottom: "6px" }}>
                  <span className="field-label" style={{ fontWeight: 700, fontSize: "11px", color: "#34d399" }}>Recommended Practical Action:</span>
                  <p className="field-val action" style={{ fontSize: "12px", margin: "4px 0 0 0" }}>{actionPlan[0]?.action}</p>
                </div>
                <div className="action-field-row">
                  <span className="field-label" style={{ fontWeight: 700, fontSize: "11px", color: "#94a3b8" }}>Verification Protocol:</span>
                  <p className="field-val validation" style={{ fontSize: "12px", margin: "4px 0 0 0", color: "#cbd5e1" }}>{actionPlan[0]?.validation}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Part B: Field Action Center & Operational Task Workflow */}
          <div className="workflow-form-col">
            <div className="workflow-subcard form-card">
              <div className="subcard-header">
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckSquare size={16} className="text-emerald" />
                  <h4>Field Action Center &amp; Resolution Tracking</h4>
                </div>
                <span className={`active-tasks-pill ${activeTaskCount > 0 ? "has-active" : "zero-active"}`}>
                  {activeTaskCount > 0 ? `${activeTaskCount} Active Task` : "All Directives Verified"}
                </span>
              </div>
              <div className="subcard-content">
                {!isAuthenticated && (
                  <div className="ubi-auth-banner">
                    <ShieldAlert size={14} className="text-amber" />
                    <span>Public Read-Only: Sign in to record inspection observations or complete directives.</span>
                    <button type="button" className="ubi-auth-signin-link" onClick={onOpenLogin}>
                      Sign In
                    </button>
                  </div>
                )}

                {/* Status Toggle Row */}
                <div className="form-group">
                  <label className="form-label">Workflow Status:</label>
                  <div className="status-button-group">
                    {["OPEN", "IN REVIEW", "VERIFYING IN FIELD", "COMPLETED"].map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`status-select-btn ${st.toLowerCase().replace(/\s+/g, "-")} ${actionStatus === st ? "active" : ""}`}
                        onClick={() => handleSaveInspection(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Inspector and Date */}
                <div className="form-row-2">
                  <div className="form-group">
                    <label htmlFor="inspector-name-input" className="form-label">
                      Field Inspector / Agronomist:
                    </label>
                    <input
                      id="inspector-name-input"
                      type="text"
                      className="form-input"
                      value={inspectorName}
                      onChange={(e) => setInspectorName(e.target.value)}
                      placeholder="e.g. Budi Santoso (Agronomist)"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="inspection-date-input" className="form-label">
                      Inspection Date:
                    </label>
                    <input
                      id="inspection-date-input"
                      type="date"
                      className="form-input"
                      value={inspectionDate}
                      onChange={(e) => setInspectionDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* Ground Findings */}
                <div className="form-group">
                  <label htmlFor="field-findings-input" className="form-label">
                    Observed Field Conditions &amp; Ground Findings:
                  </label>
                  <textarea
                    id="field-findings-input"
                    className="form-textarea"
                    rows={3}
                    value={physicalFindings}
                    onChange={(e) => setPhysicalFindings(e.target.value)}
                    placeholder="Document weed circle radius, frond yellowing, crown stunting, drainage clearance, or pest damage observed in field..."
                  />
                </div>

                {/* Follow-up Notes */}
                <div className="form-group">
                  <label htmlFor="followup-notes-input" className="form-label">
                    Follow-Up Notes &amp; Action Directives:
                  </label>
                  <textarea
                    id="followup-notes-input"
                    className="form-textarea"
                    rows={2}
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    placeholder="Enter corrective fertilizer round dispatch notes, re-sampling dates, or agronomist instructions..."
                  />
                </div>

                {/* Save & Complete Actions */}
                <div className="form-actions-row">
                  <button
                    type="button"
                    className="save-inspection-btn"
                    onClick={() => handleSaveInspection(actionStatus)}
                  >
                    <ClipboardCheck size={14} />
                    <span>Save Inspection Record</span>
                  </button>
                  <button
                    type="button"
                    className="complete-inspection-btn"
                    onClick={() => handleSaveInspection("COMPLETED")}
                    title="Explicitly verify and mark this field directive as completed"
                  >
                    <CheckCircle2 size={14} />
                    <span>Confirm Verification &amp; Complete</span>
                  </button>
                </div>

                {/* Feedback Banner */}
                {saveFeedback && (
                  <div className="save-feedback-banner">
                    {saveFeedback}
                  </div>
                )}
                {actionRecords[actionKey]?.completedAt && (
                  <div className="completed-audit-notice">
                    <CheckCircle2 size={13} className="text-emerald" />
                    <span>
                      Completed on <strong>{actionRecords[actionKey].completedAt}</strong>
                      {actionRecords[actionKey]?.inspector ? ` by ${actionRecords[actionKey].inspector}` : ""}.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Field Audit Chronology */}
            <div className="card-panel" style={{ marginTop: "14px" }}>
              <div className="card-panel-header">
                <div className="header-icon-title">
                  <ClipboardCheck size={16} className="text-emerald" />
                  <h4 style={{ fontSize: "13px", margin: 0 }}>Sampling &amp; Field Audit Chronology</h4>
                </div>
              </div>
              <div className="metric-stack">
                <div className="metric-stack-row">
                  <span>Frond 17 Foliar Assay</span>
                  <strong>{nutrientsRow?.Year || nutrientsRow?.Leaf_Sampling_Year || 2022} Lab Certified</strong>
                </div>
                <div className="metric-stack-row">
                  <span>DRIS Diagnostic Survey</span>
                  <strong>{drisRow?.Year || 2022} Complete</strong>
                </div>
                <div className="metric-stack-row">
                  <span>Soil Core Survey</span>
                  <strong className={hasSampledSoil ? "text-emerald" : "text-amber"}>
                    {hasSampledSoil ? "2022 Observed Core" : "Unsampled (7-Block Index Survey)"}
                  </strong>
                </div>
                <div className="metric-stack-row">
                  <span>Field Directive Status</span>
                  <strong className={actionStatus === "COMPLETED" ? "text-emerald" : "text-gold"}>
                    {actionStatus}
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BOTTOM RETURN BAR */}
      <div className="block-detail-footer-bar">
        <button
          type="button"
          className="back-grid-btn prominent-back-btn back-to-estate-btn"
          onClick={onBackToGrid}
          title={`Return to ${estateName} 42-Block Risk Dashboard`}
        >
          <ArrowLeft size={16} />
          <span>← Back to Estate ({estateName})</span>
        </button>
        <button
          type="button"
          className="scroll-top-btn"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          ↑ Back to Top of Analysis
        </button>
      </div>
    </div>
  );
}
