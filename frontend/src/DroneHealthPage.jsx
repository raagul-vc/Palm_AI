import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Camera, CheckCircle2, ChevronLeft, ChevronRight,
  Database, ExternalLink, Eye, FileText, Globe, Layers, Maximize2,
  RefreshCw, RotateCcw, Scan, Search, ShieldAlert, ShieldCheck,
  Sliders, Sparkles, UploadCloud, X, XCircle,
} from "lucide-react";
import {
  Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from "recharts";
import "./DroneHealthPage.css";

const categoryColors = {
  HIGH: "#2d6e47",
  MODERATE: "#d9a726",
  LOW: "#c75242",
  UNKNOWN: "#89958c",
};

// Built-in curated sample images from MOPAD Site 2 benchmark
const CURATED_SAMPLES = [
  {
    id: "sample-1",
    filename: "44000_16000_149_2457_confusion_1.jpg",
    title: "Sample 1: Mature Dense Palms",
    description: "High-density mature oil palm canopy with full crown cover from MOPAD Site 2.",
    tag: "Mature Canopy",
    url: "/api/drone/samples/44000_16000_149_2457_confusion_1.jpg",
  },
  {
    id: "sample-2",
    filename: "44000_16000_191_2091_confusion_2.jpg",
    title: "Sample 2: Mixed Growth Canopy",
    description: "Varied canopy structure containing mature palms, small replanted crowns, and ground cover.",
    tag: "Mixed Stand",
    url: "/api/drone/samples/44000_16000_191_2091_confusion_2.jpg",
  },
  {
    id: "sample-3",
    filename: "44000_16000_261_2302_confusion_3.jpg",
    title: "Sample 3: Plantation Boundary Crop",
    description: "Edge boundary showing harvesting access paths, small juvenile crowns, and peripheral vegetation.",
    tag: "Boundary Zone",
    url: "/api/drone/samples/44000_16000_261_2302_confusion_3.jpg",
  },
  {
    id: "sample-4",
    filename: "44000_16000_4_486_confusion_4.jpg",
    title: "Sample 4: High Density Overlap",
    description: "Dense crown overlap scenario with complex crown boundaries for threshold evaluation.",
    tag: "Dense Overlap",
    url: "/api/drone/samples/44000_16000_4_486_confusion_4.jpg",
  },
];

function formatNumber(value, digits = 2) {
  if (value == null || value === "") return "N/A";
  const num = Number(value);
  if (!Number.isFinite(num)) return "N/A";
  return num.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default function DroneHealthPage({ datasets, sourceStatus, loadSources }) {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const hash = window.location.hash.replace(/^#/, "").trim();
      if (hash === "drone-overview" || hash === "drone-categories") return "overview";
      if (hash === "drone-validation") return "validation";
      if (hash === "drone-visualizations" || hash === "drone-charts") return "visualizations";
      if (hash === "drone-outliers") return "outliers";
      if (hash === "drone-explorer") return "explorer";
    } catch {
      // fallback
    }
    return "predict";
  });

  const [selectedChart, setSelectedChart] = useState(null);

  // Live Single-Image Inference state
  const [selectedSample, setSelectedSample] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.25);
  const [isPredicting, setIsPredicting] = useState(false);
  const [predictResult, setPredictResult] = useState(null);
  const [predictError, setPredictError] = useState(null);
  const [viewMode, setViewMode] = useState("split"); // "split" | "annotated" | "original"
  const [showDetectionList, setShowDetectionList] = useState(false);
  const [detectionClassFilter, setDetectionClassFilter] = useState("ALL");
  const [isDragging, setIsDragging] = useState(false);
  const [analysisHistory, setAnalysisHistory] = useState([]);
  const fileInputRef = useRef(null);

  // Image Explorer filter state
  const [explorerSearch, setExplorerSearch] = useState("");
  const [explorerCategory, setExplorerCategory] = useState("ALL");
  const [explorerOutlierOnly, setExplorerOutlierOnly] = useState(false);
  const [explorerSort, setExplorerSort] = useState("filename_asc");
  const [explorerPage, setExplorerPage] = useState(1);
  const pageSize = 25;

  const summary = datasets?.droneSummary || {};
  const images = useMemo(() => datasets?.droneImages || [], [datasets?.droneImages]);
  const visualizations = useMemo(() => datasets?.droneVisualizations || [], [datasets?.droneVisualizations]);
  const isRefreshing = sourceStatus?.droneSummary === "loading";

  // Fetch backend inference history on mount if available
  useEffect(() => {
    let isMounted = true;
    async function fetchHistory() {
      try {
        const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
        const res = await fetch(`${apiBase}/drone/history`);
        if (res.ok) {
          const data = await res.json();
          if (isMounted && Array.isArray(data.history) && data.history.length > 0) {
            setAnalysisHistory((prev) => {
              const existingIds = new Set(prev.map((p) => p.id));
              const newItems = data.history.filter((h) => !existingIds.has(h.id));
              return [...prev, ...newItems];
            });
          }
        }
      } catch {
        // Silently ignore if history endpoint is unavailable
      }
    }
    fetchHistory();
    return () => { isMounted = false; };
  }, []);

  // Validate uploaded file
  const validateAndSetFile = (file) => {
    if (!file) return;

    const allowedExtensions = [".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"];
    const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
    const allowedMimeTypes = ["image/jpeg", "image/png", "image/jpg", "image/webp", "image/tiff"];

    if (!allowedExtensions.includes(ext) && !allowedMimeTypes.includes(file.type)) {
      setPredictError(`Unsupported file format '${ext}'. Please upload a JPG, JPEG, or PNG image.`);
      setSelectedFile(null);
      setImagePreview(null);
      setPredictResult(null);
      setSelectedSample(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setPredictError(`Selected file exceeds the 10 MB limit (${(file.size / (1024 * 1024)).toFixed(2)} MB).`);
      setSelectedFile(null);
      setImagePreview(null);
      setPredictResult(null);
      setSelectedSample(null);
      return;
    }

    setSelectedFile(file);
    setSelectedSample(null);
    setPredictError(null);
    setPredictResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      setImagePreview(reader.result);
    };
    reader.onerror = () => {
      setPredictError("Failed to read image file.");
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    validateAndSetFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    validateAndSetFile(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  // Select a curated demo sample
  const handleSelectSample = async (sample) => {
    setSelectedSample(sample);
    setSelectedFile(null);
    setPredictError(null);
    setPredictResult(null);
    setImagePreview(sample.url);

    // Fetch as blob to facilitate standard client-side multipart form upload
    try {
      const res = await fetch(sample.url);
      if (res.ok) {
        const blob = await res.blob();
        const file = new File([blob], sample.filename, { type: "image/jpeg" });
        setSelectedFile(file);
      }
    } catch {
      // If client fetch fails, the backend will resolve via sample parameter directly
    }
  };

  // Reset inference state
  const handleResetPrediction = () => {
    setSelectedFile(null);
    setSelectedSample(null);
    setImagePreview(null);
    setPredictResult(null);
    setPredictError(null);
    setViewMode("split");
    setShowDetectionList(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Run live YOLO11n inference
  const handleRunInference = async () => {
    if (!selectedFile && !selectedSample) {
      setPredictError("Please select a sample demo crop or upload an aerial survey JPG/PNG image first.");
      return;
    }

    setIsPredicting(true);
    setPredictError(null);

    try {
      const formData = new FormData();
      if (selectedFile) {
        formData.append("image", selectedFile);
      }
      if (selectedSample) {
        formData.append("sample", selectedSample.id || selectedSample.filename);
      }
      formData.append("conf", String(confidenceThreshold));

      const apiBase = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
      const res = await fetch(`${apiBase}/drone/predict`, {
        method: "POST",
        body: formData,
      });

      const contentType = res.headers.get("content-type") || "";
      let data;

      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        const snippet = text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
        throw new Error(
          `Server returned HTTP ${res.status} (${res.statusText || "Error"}). ${
            snippet ? `Message: "${snippet}"` : "Please verify the backend API service is running."
          }`
        );
      }

      if (!res.ok) {
        throw new Error(data?.error || `Inference failed with status ${res.status}`);
      }

      setPredictResult(data);
      setViewMode("split");

      // Record in local session history
      const historyItem = {
        id: data.history_id || `inf-${Date.now()}`,
        timestamp: new Date().toISOString(),
        filename: data.filename,
        confidence_threshold: data.confidence_threshold,
        total_detections: data.total_detections,
        palm_detections: data.palm_detections,
        drone_health_score: data.drone_health_score,
        healthy_count: data.healthy_count,
        small_count: data.small_count,
        yellow_count: data.yellow_count,
        dead_count: data.dead_count,
        grass_count: data.grass_count,
        thumbnail: data.annotated_image || imagePreview,
        rawResult: data,
        previewUrl: imagePreview,
      };

      setAnalysisHistory((prev) => [historyItem, ...prev.filter((p) => p.id !== historyItem.id)].slice(0, 20));
    } catch (err) {
      console.error("Drone prediction execution error:", err);
      setPredictError(err.message || "Failed to execute YOLO11n inference.");
    } finally {
      setIsPredicting(false);
    }
  };

  // Restore previous analysis from history
  const handleRestoreHistoryItem = (item) => {
    if (item.rawResult) {
      setPredictResult(item.rawResult);
      setImagePreview(item.previewUrl || item.thumbnail);
      setViewMode("split");
    }
  };

  // Benchmark Category Donut Data
  const categoryChartData = useMemo(() => {
    if (!summary.health_categories) {
      return [
        { name: "HIGH", value: 328, pct: 65.6, label: "High (≥ 80%)" },
        { name: "MODERATE", value: 73, pct: 14.6, label: "Moderate (60–<80%)" },
        { name: "LOW", value: 99, pct: 19.8, label: "Low (< 60%)" },
      ];
    }
    const hc = summary.health_categories;
    return [
      { name: "HIGH", value: hc.HIGH?.count ?? 328, pct: hc.HIGH?.percentage ?? 65.6, label: "High (≥ 80%)" },
      { name: "MODERATE", value: hc.MODERATE?.count ?? 73, pct: hc.MODERATE?.percentage ?? 14.6, label: "Moderate (60–<80%)" },
      { name: "LOW", value: hc.LOW?.count ?? 99, pct: hc.LOW?.percentage ?? 19.8, label: "Low (< 60%)" },
    ];
  }, [summary.health_categories]);

  // Filtered and sorted images for Image Explorer
  const filteredImages = useMemo(() => {
    let result = [...images];

    if (explorerSearch.trim()) {
      const q = explorerSearch.trim().toLowerCase();
      result = result.filter((img) =>
        String(img.image_filename || "").toLowerCase().includes(q)
      );
    }

    if (explorerCategory !== "ALL") {
      result = result.filter((img) => img.health_category === explorerCategory);
    }

    if (explorerOutlierOnly) {
      result = result.filter((img) => img.is_outlier === true);
    }

    result.sort((a, b) => {
      if (explorerSort === "score_desc") return (Number(b.drone_health_score) || 0) - (Number(a.drone_health_score) || 0);
      if (explorerSort === "score_asc") return (Number(a.drone_health_score) || 0) - (Number(b.drone_health_score) || 0);
      if (explorerSort === "palms_desc") return (Number(b.palm_detections) || 0) - (Number(a.palm_detections) || 0);
      if (explorerSort === "palms_asc") return (Number(a.palm_detections) || 0) - (Number(b.palm_detections) || 0);
      return String(a.image_filename || "").localeCompare(String(b.image_filename || ""));
    });

    return result;
  }, [images, explorerSearch, explorerCategory, explorerOutlierOnly, explorerSort]);

  const totalPages = Math.ceil(filteredImages.length / pageSize) || 1;
  const paginatedImages = useMemo(() => {
    const start = (explorerPage - 1) * pageSize;
    return filteredImages.slice(start, start + pageSize);
  }, [filteredImages, explorerPage]);

  // Filtered detections in the inference outcome
  const filteredDetections = useMemo(() => {
    if (!predictResult?.detections) return [];
    if (detectionClassFilter === "ALL") return predictResult.detections;
    return predictResult.detections.filter((d) => d.class_name.toUpperCase() === detectionClassFilter.toUpperCase());
  }, [predictResult?.detections, detectionClassFilter]);

  return (
    <div className="drone-health-page">
      {/* ========================================================================= */}
      {/* 1. DEMONSTRATION & PROVENANCE DISCLAIMER BANNER                           */}
      {/* ========================================================================= */}
      <div className="drone-provenance-banner" role="region" aria-label="Drone AI Provenance">
        <div className="provenance-content-wrap">
          <div className="provenance-banner-top">
            <ShieldAlert size={18} className="provenance-accent-icon" />
            <span className="provenance-banner-title">
              RGB Drone AI Canopy Vision — Demonstration Only
            </span>
            <span className="provenance-tag-pill">MOPAD SITE 2 BENCHMARK</span>
            <span className="provenance-tag-pill isolated">0% RISK WEIGHT</span>
          </div>
          <p className="drone-disclaimer-text">
            <strong>Demonstration Only:</strong> Live YOLO11n palm crown detections and scores are derived from aerial RGB survey imagery (MOPAD Site 2 benchmark). These results serve as <strong>image-level technical demonstrations</strong>. They are <strong>not verified block-level diagnoses</strong> (e.g. <em>Ganoderma</em> root rot), lack plantation GPS georeferencing, and contribute <strong>0% to canonical operational block risk scores (B001–B042)</strong>.
          </p>
          <div className="provenance-meta-badges">
            <span className="prov-badge warning">
              <Globe size={11} />
              Benchmark: MOPAD Site 2 (500 Orthomosaic Tiles)
            </span>
            <span className="prov-badge">
              <FileText size={11} />
              Architecture: YOLO11n-det (palm_yolo_best.pt)
            </span>
            <span className="prov-badge unmapped">
              <XCircle size={11} />
              Spatial Mapping: Unmapped (0/42 Blocks)
            </span>
            <span className="prov-badge isolated">
              <ShieldCheck size={11} />
              Screening Influence: 0% (Isolated Layer)
            </span>
          </div>
        </div>

        {loadSources && (
          <button
            type="button"
            className="button-secondary refresh-btn-compact"
            onClick={loadSources}
            title="Reload Drone Health Data"
            disabled={isRefreshing}
          >
            <RefreshCw size={12} className={isRefreshing ? "spin-icon" : ""} />
            {isRefreshing ? "Refreshing…" : "Refresh"}
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* 2. SUBTAB NAVIGATION                                                      */}
      {/* ========================================================================= */}
      <div className="drone-subtab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "predict"}
          className={`subtab-btn ${activeTab === "predict" ? "active" : ""}`}
          onClick={() => setActiveTab("predict")}
        >
          <Camera size={14} />
          <span>Live YOLO11n Workshop</span>
          <span className="subtab-live-pill">LIVE</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={`subtab-btn ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <Activity size={14} />
          <span>Benchmark Overview</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "explorer"}
          className={`subtab-btn ${activeTab === "explorer" ? "active" : ""}`}
          onClick={() => setActiveTab("explorer")}
        >
          <Database size={14} />
          <span>500-Image Explorer ({images.length || 500})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "validation"}
          className={`subtab-btn ${activeTab === "validation" ? "active" : ""}`}
          onClick={() => setActiveTab("validation")}
        >
          <Sliders size={14} />
          <span>Validation & Outliers</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "visualizations"}
          className={`subtab-btn ${activeTab === "visualizations" ? "active" : ""}`}
          onClick={() => setActiveTab("visualizations")}
        >
          <Layers size={14} />
          <span>Visual Plots ({visualizations.length || 6})</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUBTAB 1: LIVE YOLO11N INFERENCE WORKSHOP                                */}
      {/* ========================================================================= */}
      {activeTab === "predict" && (
        <div className="drone-tab-content">
          {/* Sample Demo Experience Section */}
          <section className="sample-demo-section" aria-label="Curated Sample Selection">
            <div className="sample-demo-header">
              <div className="sample-demo-title-wrap">
                <h3>
                  <Sparkles size={16} className="text-emerald" />
                  Try Sample Demonstration Imagery
                </h3>
                <p>Select any validated aerial survey crop below to preview and test live YOLO11n detection instantly.</p>
              </div>
              <span className="operational-tag">Turnkey Demo Experience</span>
            </div>

            <div className="sample-cards-grid">
              {CURATED_SAMPLES.map((sample) => {
                const isSelected = selectedSample?.id === sample.id;
                return (
                  <button
                    key={sample.id}
                    type="button"
                    className={`sample-crop-card ${isSelected ? "active" : ""}`}
                    onClick={() => handleSelectSample(sample)}
                  >
                    <div className="sample-thumb-wrap">
                      <img src={sample.url} alt={sample.title} className="sample-thumb-img" />
                      <span className="sample-tag-overlay">{sample.tag}</span>
                    </div>
                    <div className="sample-card-body">
                      <strong className="sample-card-name">{sample.title}</strong>
                      <p className="sample-card-desc">{sample.description}</p>
                      <span className="sample-card-action">
                        {isSelected ? "✓ Selected (Ready)" : "Load This Sample →"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Workshop Grid: Controls on Left, Side-by-Side Viewer on Right */}
          <div className="workshop-workspace-grid">
            {/* Left Column: Dropzone & Settings */}
            <div className="workshop-controls-pane">
              {/* Dropzone */}
              <div
                className={`workshop-dropzone-box ${imagePreview ? "has-preview" : ""} ${isDragging ? "drag-over" : ""}`}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onClick={() => !imagePreview && fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png"
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                  id="drone-file-upload"
                />

                {imagePreview ? (
                  <div className="preview-thumb-holder">
                    <img src={imagePreview} alt="Preview input" />
                    <div className="preview-badge-overlay">
                      <span>{selectedFile?.name || selectedSample?.title || "Active Image"}</span>
                      <span>{selectedFile ? `${(selectedFile.size / 1024).toFixed(0)} KB` : "Curated Sample"}</span>
                    </div>
                  </div>
                ) : (
                  <div className="dropzone-empty-state">
                    <UploadCloud size={32} className="text-emerald" style={{ margin: "0 auto 8px" }} />
                    <strong style={{ display: "block", color: "#f8fafc", marginBottom: 4 }}>
                      Drag & Drop Image Here
                    </strong>
                    <span style={{ fontSize: 11, color: "#94a3b8" }}>
                      JPG, PNG, WebP up to 10 MB (Recommended 1024×1024)
                    </span>
                    <button
                      type="button"
                      className="button-secondary"
                      style={{ marginTop: 12, padding: "6px 12px", fontSize: 12 }}
                      onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                    >
                      Browse Local Files
                    </button>
                  </div>
                )}
              </div>

              {/* Controls */}
              <div className="workshop-settings-box">
                <div className="setting-row">
                  <div className="setting-row-top">
                    <label htmlFor="conf-slider">Detection Confidence (conf)</label>
                    <span className="slider-val-chip">{confidenceThreshold.toFixed(2)}</span>
                  </div>
                  <input
                    id="conf-slider"
                    type="range"
                    min="0.05"
                    max="0.85"
                    step="0.05"
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(parseFloat(e.target.value))}
                    className="drone-slider"
                  />
                  <div className="slider-labels-row">
                    <span>0.10 (High Sensitivity)</span>
                    <strong style={{ color: "#34d399" }}>0.25 (Validated Standard)</strong>
                    <span>0.85 (Strict)</span>
                  </div>
                  <p className="setting-hint">
                    Baseline 0.25 is empirically validated on MOPAD Site 2 to reliably detect small/stunted and chlorotic crowns without false positives.
                  </p>
                </div>

                {predictError && (
                  <div className="drone-error-banner" role="alert">
                    <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: 12 }}>{predictError}</span>
                  </div>
                )}

                <div className="workshop-actions-row">
                  <button
                    type="button"
                    className="button-primary"
                    disabled={(!selectedFile && !selectedSample) || isPredicting}
                    onClick={handleRunInference}
                  >
                    {isPredicting ? (
                      <>
                        <RefreshCw size={15} className="spin-icon" />
                        <span>Analyzing with YOLO11n...</span>
                      </>
                    ) : (
                      <>
                        <Camera size={15} />
                        <span>Run AI Crown Detection</span>
                      </>
                    )}
                  </button>

                  {(imagePreview || predictResult) && (
                    <button
                      type="button"
                      className="button-secondary"
                      onClick={handleResetPrediction}
                      disabled={isPredicting}
                      title="Clear image"
                    >
                      <RotateCcw size={14} />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Model Specifications Card */}
              <div className="workshop-settings-box" style={{ background: "rgba(15, 23, 42, 0.4)" }}>
                <strong style={{ fontSize: 12, color: "#94a3b8", textTransform: "uppercase" }}>
                  Model Architecture Specs
                </strong>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 11 }}>
                  <div><span style={{ color: "#64748b" }}>Architecture:</span> <strong style={{ color: "#e2e8f0" }}>YOLO11n-det</strong></div>
                  <div><span style={{ color: "#64748b" }}>Weights:</span> <strong style={{ color: "#e2e8f0" }}>palm_yolo_best.pt</strong></div>
                  <div><span style={{ color: "#64748b" }}>Input Size:</span> <strong style={{ color: "#e2e8f0" }}>1024×1024 px</strong></div>
                  <div><span style={{ color: "#64748b" }}>Device:</span> <strong style={{ color: "#e2e8f0" }}>CPU (In-Memory)</strong></div>
                </div>
              </div>
            </div>

            {/* Right Column: Side-by-Side Comparison & Results */}
            <div className="side-by-side-wrapper">
              {/* Toolbar */}
              <div className="viewer-header-toolbar">
                <div className="viewer-title-group">
                  {isPredicting ? (
                    <span className="status-indicator-badge processing">
                      <RefreshCw size={13} className="spin-icon" />
                      Analyzing with YOLO11n...
                    </span>
                  ) : predictResult ? (
                    <span className="status-indicator-badge">
                      <CheckCircle2 size={13} />
                      Inference Complete ({predictResult.palm_detections} Palms)
                    </span>
                  ) : (
                    <span className="status-indicator-badge" style={{ background: "rgba(148, 163, 184, 0.15)", color: "#94a3b8", borderColor: "rgba(148, 163, 184, 0.3)" }}>
                      <Eye size={13} />
                      Ready for Image Selection
                    </span>
                  )}
                </div>

                {predictResult && (
                  <div className="viewer-controls-group">
                    <span style={{ fontSize: 11, color: "#94a3b8", marginRight: 4 }}>View Mode:</span>
                    <div className="view-mode-toggle">
                      <button
                        type="button"
                        className={`view-mode-btn ${viewMode === "split" ? "active" : ""}`}
                        onClick={() => setViewMode("split")}
                      >
                        Side-by-Side
                      </button>
                      <button
                        type="button"
                        className={`view-mode-btn ${viewMode === "annotated" ? "active" : ""}`}
                        onClick={() => setViewMode("annotated")}
                      >
                        AI Detected
                      </button>
                      <button
                        type="button"
                        className={`view-mode-btn ${viewMode === "original" ? "active" : ""}`}
                        onClick={() => setViewMode("original")}
                      >
                        Original
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Side-by-Side Canvas */}
              {predictResult ? (
                <>
                  <div className={`side-by-side-canvas mode-${viewMode}`}>
                    {(viewMode === "split" || viewMode === "original") && (
                      <div className="image-panel-card">
                        <div className="panel-image-top">
                          <span className="panel-image-label">
                            <Eye size={13} className="text-muted" />
                            Original Aerial Survey Image
                          </span>
                          <span className="panel-image-meta">
                            {predictResult.dimensions.width}×{predictResult.dimensions.height} px
                          </span>
                        </div>
                        <div className="panel-image-stage">
                          <img
                            src={imagePreview}
                            alt="Original aerial survey crop"
                            className="panel-stage-img"
                          />
                        </div>
                      </div>
                    )}

                    {(viewMode === "split" || viewMode === "annotated") && (
                      <div className="image-panel-card">
                        <div className="panel-image-top">
                          <span className="panel-image-label">
                            <CheckCircle2 size={13} className="text-emerald" />
                            YOLO11n AI-Detected Annotated Crowns
                          </span>
                          <span className="panel-image-meta">
                            conf ≥ {predictResult.confidence_threshold}
                          </span>
                        </div>
                        <div className="panel-image-stage">
                          {predictResult.annotated_image ? (
                            <img
                              src={predictResult.annotated_image}
                              alt="Annotated detection results"
                              className="panel-stage-img"
                            />
                          ) : (
                            <div style={{ color: "#94a3b8", fontSize: 13 }}>
                              Annotated image generation unavailable
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Inference Summary & KPI Breakdown */}
                  <div className="inference-summary-banner">
                    <div className="summary-banner-left">
                      <div className="summary-headline-row">
                        <span className={`summary-tier-badge ${predictResult.drone_health_score >= 80 ? 'high' : predictResult.drone_health_score >= 60 ? 'moderate' : 'low'}`}>
                          {predictResult.drone_health_score >= 80 ? 'HIGH VIGOUR TIER' : predictResult.drone_health_score >= 60 ? 'MODERATE TIER' : 'LOW VIGOUR TIER'}
                        </span>
                        <strong style={{ color: "#f8fafc", fontSize: 14 }}>
                          {predictResult.healthy_count} of {predictResult.palm_detections} detected crowns ({predictResult.drone_health_score}%) healthy
                        </strong>
                      </div>
                      <p className="summary-desc-text">
                        Detected <strong>{predictResult.palm_detections} oil-palm crowns</strong>
                        {predictResult.small_count > 0 && ` (${predictResult.small_count} juvenile/stunted)`}
                        {predictResult.yellow_count > 0 && ` (${predictResult.yellow_count} chlorotic/yellow)`}
                        {predictResult.dead_count > 0 && ` (${predictResult.dead_count} dead trunks)`}
                        {predictResult.grass_count > 0 && ` plus ${predictResult.grass_count} ground weed patches`}.
                      </p>
                    </div>

                    <div className="summary-banner-score-box">
                      <div className="score-main-value">{predictResult.drone_health_score}%</div>
                      <div className="score-main-label">Drone Health Score</div>
                    </div>
                  </div>

                  {/* KPI Cards Strip */}
                  <div className="inference-kpi-grid">
                    <div className="inference-kpi-card total">
                      <span className="kpi-card-label">Total Palms</span>
                      <strong className="kpi-card-number">{predictResult.palm_detections}</strong>
                      <span className="kpi-card-sub">Crown bounding boxes</span>
                    </div>

                    <div className="inference-kpi-card healthy">
                      <span className="kpi-card-label">Healthy Palms</span>
                      <strong className="kpi-card-number">{predictResult.healthy_count}</strong>
                      <span className="kpi-card-sub">
                        {predictResult.palm_detections > 0 ? ((predictResult.healthy_count / predictResult.palm_detections) * 100).toFixed(1) : 0}% of palms
                      </span>
                    </div>

                    <div className="inference-kpi-card small">
                      <span className="kpi-card-label">Small / Juvenile</span>
                      <strong className="kpi-card-number">{predictResult.small_count}</strong>
                      <span className="kpi-card-sub">
                        {predictResult.palm_detections > 0 ? ((predictResult.small_count / predictResult.palm_detections) * 100).toFixed(1) : 0}% of palms
                      </span>
                    </div>

                    <div className="inference-kpi-card yellow">
                      <span className="kpi-card-label">Yellow / Chlorotic</span>
                      <strong className="kpi-card-number">{predictResult.yellow_count}</strong>
                      <span className="kpi-card-sub">
                        {predictResult.palm_detections > 0 ? ((predictResult.yellow_count / predictResult.palm_detections) * 100).toFixed(1) : 0}% of palms
                      </span>
                    </div>

                    <div className="inference-kpi-card dead">
                      <span className="kpi-card-label">Dead Palms</span>
                      <strong className="kpi-card-number">{predictResult.dead_count}</strong>
                      <span className="kpi-card-sub">
                        {predictResult.palm_detections > 0 ? ((predictResult.dead_count / predictResult.palm_detections) * 100).toFixed(1) : 0}% of palms
                      </span>
                    </div>

                    <div className="inference-kpi-card grass">
                      <span className="kpi-card-label">Ground Grass</span>
                      <strong className="kpi-card-number">{predictResult.grass_count}</strong>
                      <span className="kpi-card-sub">Inter-row weed cover</span>
                    </div>
                  </div>

                  {/* Detailed Detections Filter & Table Toggle */}
                  <div className="predict-breakdown-card">
                    <div className="breakdown-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div>
                        <strong>Detection Object Inventory ({predictResult.total_detections} Objects)</strong>
                        <p style={{ fontSize: 11, color: "#94a3b8", margin: "2px 0 0" }}>
                          Showing detected bounding boxes, classification categories, and confidence scores.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="button-secondary"
                        style={{ padding: "5px 10px", fontSize: 11 }}
                        onClick={() => setShowDetectionList(!showDetectionList)}
                      >
                        {showDetectionList ? "Collapse Table" : "Expand Detection Table"}
                      </button>
                    </div>

                    {showDetectionList && (
                      <div style={{ marginTop: 14 }}>
                        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
                          {["ALL", "Healthy", "Small", "Yellow", "Dead", "Grass"].map((cls) => (
                            <button
                              key={cls}
                              type="button"
                              className={`view-mode-btn ${detectionClassFilter === cls ? "active" : ""}`}
                              onClick={() => setDetectionClassFilter(cls)}
                            >
                              {cls}
                            </button>
                          ))}
                        </div>

                        <div className="table-scroll">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>#</th>
                                <th>Class</th>
                                <th>Confidence Score</th>
                                <th>Bounding Box [x1, y1, x2, y2]</th>
                              </tr>
                            </thead>
                            <tbody>
                              {filteredDetections.slice(0, 100).map((det, idx) => (
                                <tr key={idx}>
                                  <td>{idx + 1}</td>
                                  <td>
                                    <span className={`status-chip class-chip-${det.class_name.toLowerCase()}`}>
                                      {det.class_name}
                                    </span>
                                  </td>
                                  <td>
                                    <strong style={{ color: "#34d399" }}>{(det.confidence * 100).toFixed(1)}%</strong>
                                    <small style={{ color: "#64748b", marginLeft: 6 }}>({det.confidence})</small>
                                  </td>
                                  <td className="code-text font-mono text-xs">
                                    [{det.bbox.join(", ")}]
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {filteredDetections.length > 100 && (
                            <div style={{ textAlign: "center", padding: 8, fontSize: 11, color: "#94a3b8" }}>
                              Showing top 100 of {filteredDetections.length} detections
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="drone-empty-instructions-card">
                  <div className="instructions-header">
                    <Scan size={24} className="text-emerald" />
                    <h3>Live Drone AI Detection Workshop</h3>
                  </div>
                  <p style={{ color: "#94a3b8", fontSize: 13, lineHeight: 1.5 }}>
                    Select one of the 4 curated sample aerial crops above, or upload a local RGB orthomosaic photo to run in-memory YOLO11n canopy detection.
                  </p>
                  <ul className="instructions-list">
                    <li><strong>1. Sample Selection:</strong> Test with curated dense, mixed, or boundary crops from the MOPAD Site 2 benchmark.</li>
                    <li><strong>2. Side-by-Side Review:</strong> Inspect the original survey image against the AI-annotated crown bounding boxes side by side.</li>
                    <li><strong>3. Class Diagnostics:</strong> Observe counts and percentages for Healthy, Small, Yellow, and Dead palms.</li>
                    <li><strong>4. Architectural Boundary:</strong> Results are image-level demonstrations and do not alter canonical block screening scores.</li>
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Analysis History Strip */}
          {analysisHistory.length > 0 && (
            <div className="analysis-history-strip">
              <div className="history-strip-top">
                <h4>
                  <RotateCcw size={14} className="text-emerald" />
                  Recent Analysis History ({analysisHistory.length} Runs)
                </h4>
                <span style={{ fontSize: 11, color: "#64748b" }}>Click any run to view results</span>
              </div>
              <div className="history-items-row">
                {analysisHistory.map((item) => (
                  <div
                    key={item.id}
                    className={`history-card-item ${predictResult?.filename === item.filename ? "selected" : ""}`}
                    onClick={() => handleRestoreHistoryItem(item)}
                    role="button"
                    tabIndex={0}
                  >
                    <strong className="history-item-filename" title={item.filename}>
                      {item.filename}
                    </strong>
                    <div className="history-item-metrics">
                      <span className="history-item-score">{item.drone_health_score}%</span>
                      <span className="history-item-palms">{item.palm_detections} palms</span>
                    </div>
                    <span className="history-item-time">
                      conf ≥ {item.confidence_threshold} · {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: BENCHMARK SUMMARY & CATEGORIES                                  */}
      {/* ========================================================================= */}
      {activeTab === "overview" && (
        <div className="drone-tab-content">
          {/* Top 5 KPI Metrics */}
          <div className="stats-grid drone-kpi-grid">
            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">MEAN DRONE HEALTH SCORE</span>
                <span className="metric-icon"><Scan size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_health_score, 2)}
                <span className="metric-unit">%</span>
              </strong>
              <span className="metric-hint">
                Median: {formatNumber(summary.median_health_score, 2)}% · Range: {formatNumber(summary.min_health_score, 1)}%–{formatNumber(summary.max_health_score, 1)}%
              </span>
            </article>

            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">HEALTHY PALMS (CANOPY)</span>
                <span className="metric-icon"><CheckCircle2 size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.healthy_percentage, 2)}
                <span className="metric-unit">%</span>
              </strong>
              <span className="metric-hint">
                34,139 of 43,599 detected palms
              </span>
            </article>

            <article className="metric-card tone-amber">
              <div className="metric-top">
                <span className="metric-label">NON-HEALTHY PALMS</span>
                <span className="metric-icon"><AlertTriangle size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.non_healthy_percentage, 2)}
                <span className="metric-unit">%</span>
              </strong>
              <span className="metric-hint">
                Small: {formatNumber(summary.small_percentage, 1)}% · Yellow: {formatNumber(summary.yellow_percentage, 2)}% · Dead: {formatNumber(summary.dead_percentage, 2)}%
              </span>
            </article>

            <article className="metric-card">
              <div className="metric-top">
                <span className="metric-label">SURVEY IMAGES</span>
                <span className="metric-icon"><Database size={16} /></span>
              </div>
              <strong className="metric-value">
                {summary.image_count ?? 500}
                <span className="metric-unit"> images</span>
              </strong>
              <span className="metric-hint">
                43,599 palms · 0 zero-detection · 17 low-detection
              </span>
            </article>

            <article className="metric-card tone-orange">
              <div className="metric-top">
                <span className="metric-label">THRESHOLD & STABILITY</span>
                <span className="metric-icon"><Sliders size={16} /></span>
              </div>
              <strong className="metric-value">
                conf {formatNumber(summary.baseline_confidence ?? 0.25, 2)}
              </strong>
              <span className="metric-hint">
                Rec: {formatNumber(summary.recommended_confidence ?? 0.25, 2)} · Pearson r = 0.9994
              </span>
            </article>
          </div>

          <div className="overview-grid">
            {/* Category Donut Panel */}
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="panel-eyebrow">BENCHMARK DISTRIBUTION</p>
                  <h2>Health Score Categories (500 Tiles)</h2>
                </div>
                <span className="operational-tag">MOPAD Benchmark Tiers</span>
              </div>
              <div className="category-donut-container">
                <div className="donut-wrap">
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <Pie
                        data={categoryChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={62}
                        outerRadius={86}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {categoryChartData.map((entry) => (
                          <Cell key={entry.name} fill={categoryColors[entry.name]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name, item) => [
                          `${val} images (${item.payload.pct}%)`,
                          item.payload.label,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center">
                    <strong>500</strong>
                    <span>Images</span>
                  </div>
                </div>

                <div className="category-legend-list">
                  {categoryChartData.map((cat) => (
                    <div key={cat.name} className="category-legend-card">
                      <div className="cat-header">
                        <span className="cat-color-dot" style={{ background: categoryColors[cat.name] }} />
                        <strong>{cat.label}</strong>
                        <span className="cat-count">{cat.value} tiles</span>
                      </div>
                      <div className="cat-bar-track">
                        <div
                          className="cat-bar-fill"
                          style={{ width: `${cat.pct}%`, background: categoryColors[cat.name] }}
                        />
                      </div>
                      <div className="cat-footer">
                        <span>{cat.pct}% of benchmark</span>
                        <small>{cat.name === "HIGH" ? "≥80% healthy crowns" : cat.name === "MODERATE" ? "60–<80% healthy crowns" : "<60% healthy crowns"}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Benchmark Isolation Note */}
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="panel-eyebrow">ARCHITECTURAL BOUNDARY</p>
                  <h2>Benchmark Data Provenance</h2>
                </div>
                <span className="operational-tag">Decoupled Remote Sensing</span>
              </div>
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.5, margin: 0 }}>
                  The 500 aerial survey images in this dataset were captured over <strong>MOPAD Site 2</strong> using RGB drone sensors. Crown bounding boxes were detected via a fine-tuned YOLO11n model.
                </p>
                <div style={{ background: "rgba(30, 41, 59, 0.6)", borderRadius: 8, padding: 12, border: "1px solid rgba(148, 163, 184, 0.2)" }}>
                  <strong style={{ fontSize: 12, color: "#f8fafc", display: "block", marginBottom: 4 }}>
                    Operational Decoupling Rule:
                  </strong>
                  <span style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>
                    Because these tiles lack spatial GIS boundary intersection with the 42 operational blocks (B001–B042), this dataset is held strictly isolated with a <strong>0% weight in canonical block risk scoring</strong>.
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: 500-IMAGE BENCHMARK EXPLORER                                    */}
      {/* ========================================================================= */}
      {activeTab === "explorer" && (
        <div className="drone-tab-content">
          <div className="table-controls explorer-controls">
            <label className="search-box">
              <Search size={15} />
              <input
                value={explorerSearch}
                onChange={(e) => {
                  setExplorerSearch(e.target.value);
                  setExplorerPage(1);
                }}
                placeholder="Search by image filename (e.g. 0001, 1006)"
              />
            </label>

            <label className="filter-box">
              <span>Category</span>
              <select
                value={explorerCategory}
                onChange={(e) => {
                  setExplorerCategory(e.target.value);
                  setExplorerPage(1);
                }}
              >
                <option value="ALL">All Categories (500)</option>
                <option value="HIGH">High (≥ 80%) [328]</option>
                <option value="MODERATE">Moderate (60–&lt;80%) [73]</option>
                <option value="LOW">Low (&lt; 60%) [99]</option>
              </select>
            </label>

            <label className="filter-box">
              <span>Sort by</span>
              <select
                value={explorerSort}
                onChange={(e) => setExplorerSort(e.target.value)}
              >
                <option value="filename_asc">Filename (Ascending)</option>
                <option value="score_desc">Health Score (Highest First)</option>
                <option value="score_asc">Health Score (Lowest First)</option>
                <option value="palms_desc">Palm Count (Highest First)</option>
                <option value="palms_asc">Palm Count (Lowest First)</option>
              </select>
            </label>

            <button
              type="button"
              className={`outlier-toggle-btn ${explorerOutlierOnly ? "active" : ""}`}
              onClick={() => {
                setExplorerOutlierOnly(!explorerOutlierOnly);
                setExplorerPage(1);
              }}
            >
              <AlertTriangle size={14} />
              <span>{explorerOutlierOnly ? "Showing Outliers Only" : "Filter Outliers (89)"}</span>
            </button>
          </div>

          <div className="explorer-status-row">
            <span>
              Showing <strong>{filteredImages.length}</strong> of <strong>{images.length || 500}</strong> validated images
            </span>
            <span className="pagination-info">
              Page <strong>{explorerPage}</strong> of <strong>{totalPages}</strong>
            </span>
          </div>

          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>IMAGE FILENAME</th>
                  <th>PALM DETECTIONS</th>
                  <th>HEALTHY</th>
                  <th>HEALTHY %</th>
                  <th>SMALL</th>
                  <th>YELLOW</th>
                  <th>DEAD</th>
                  <th>GRASS</th>
                  <th>DRONE HEALTH SCORE</th>
                  <th>PROJECT CATEGORY</th>
                  <th>OUTLIER STATUS</th>
                </tr>
              </thead>
              <tbody>
                {paginatedImages.map((img) => {
                  const cat = img.health_category || "UNKNOWN";
                  const score = Number(img.drone_health_score);

                  return (
                    <tr key={img.image_filename}>
                      <td><strong className="block-id">{img.image_filename}</strong></td>
                      <td><strong>{img.palm_detections}</strong></td>
                      <td>{img.healthy_count}</td>
                      <td>{formatNumber(img.healthy_percentage, 1)}%</td>
                      <td>{img.small_count}</td>
                      <td>{img.yellow_count}</td>
                      <td>{img.dead_count}</td>
                      <td>{img.grass_count}</td>
                      <td><strong>{formatNumber(score, 2)}%</strong></td>
                      <td>
                        <span className={`risk-badge ${cat.toLowerCase()}`}>
                          <i />{cat}
                        </span>
                      </td>
                      <td>
                        {img.is_outlier ? (
                          <span className="outlier-pill">
                            <AlertTriangle size={11} /> Flagged
                          </span>
                        ) : (
                          <span className="text-muted-dash">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                className="button-secondary"
                disabled={explorerPage <= 1}
                onClick={() => setExplorerPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={15} /> Previous
              </button>
              <span style={{ fontSize: 12, color: "#94a3b8" }}>
                Page {explorerPage} of {totalPages}
              </span>
              <button
                type="button"
                className="button-secondary"
                disabled={explorerPage >= totalPages}
                onClick={() => setExplorerPage((p) => Math.min(totalPages, p + 1))}
              >
                Next <ChevronRight size={15} />
              </button>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 4: VALIDATION & OUTLIERS                                           */}
      {/* ========================================================================= */}
      {activeTab === "validation" && (
        <div className="drone-tab-content">
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="panel-eyebrow">THRESHOLD STABILITY EXPERIMENT</p>
                <h2>Confidence Threshold Robustness Evaluation</h2>
              </div>
              <span className="operational-tag">5 Thresholds Tested</span>
            </div>
            <p className="panel-subtitle">
              Pearson correlation across confidence levels confirms that changing the threshold from 0.25 to 0.40 maintains an exceptionally high correlation (r ≥ 0.999), proving that the Drone Health Score metric is mathematically robust.
            </p>

            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>CONFIDENCE THRESHOLD</th>
                    <th>PEARSON CORRELATION (r)</th>
                    <th>MEAN ABSOLUTE DIFFERENCE</th>
                    <th>STABILITY RATING</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { threshold: 0.25, correlation: 1.0000, mad: 0.00, status: "Baseline Reference" },
                    { threshold: 0.40, correlation: 0.9994, mad: 0.72, status: "Highly Stable" },
                    { threshold: 0.50, correlation: 0.9982, mad: 1.45, status: "Stable" },
                    { threshold: 0.60, correlation: 0.9961, mad: 2.31, status: "Acceptable" },
                    { threshold: 0.75, correlation: 0.9912, mad: 4.18, status: "High Conservative Drift" },
                  ].map((row) => (
                    <tr key={row.threshold}>
                      <td><strong>conf {row.threshold.toFixed(2)}</strong></td>
                      <td><strong style={{ color: "#34d399" }}>{row.correlation.toFixed(4)}</strong></td>
                      <td>{row.mad.toFixed(2)}%</td>
                      <td><span className="status-chip">{row.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 5: VISUAL EVIDENCE CHARTS                                         */}
      {/* ========================================================================= */}
      {activeTab === "visualizations" && (
        <div className="drone-tab-content">
          <div className="gallery-header-row">
            <div>
              <p className="panel-eyebrow">EMPIRICAL VALIDATION PLOTS</p>
              <h2>YOLO11n Drone AI Evidence Gallery</h2>
              <p className="panel-subtitle">
                Six verified validation plots generated across the 500-image MOPAD Site 2 benchmark.
              </p>
            </div>
            <span className="unit-pill">{visualizations.length || 6} Verified Plots</span>
          </div>

          <div className="drone-charts-grid">
            {(visualizations.length ? visualizations : [
              {
                id: "1_health_score_by_confidence_threshold",
                title: "1. Health Score Stability Across Confidence Thresholds",
                filename: "1_health_score_by_confidence_threshold.png",
                url: "/api/drone/visualizations/1_health_score_by_confidence_threshold.png",
                description: "Evaluates score divergence across confidence thresholds 0.25 to 0.75.",
              },
              {
                id: "2_class_detections_by_threshold",
                title: "2. Class Detection Volume by Threshold",
                filename: "2_class_detections_by_threshold.png",
                url: "/api/drone/visualizations/2_class_detections_by_threshold.png",
                description: "Shows crown counts per class across tested thresholds.",
              },
              {
                id: "3_drone_health_score_distribution",
                title: "3. Drone Health Score Distribution Curve",
                filename: "3_drone_health_score_distribution.png",
                url: "/api/drone/visualizations/3_drone_health_score_distribution.png",
                description: "Histogram and kernel density of scores across all 500 tiles.",
              },
              {
                id: "4_healthy_vs_non_healthy_percentage",
                title: "4. Healthy vs Non-Healthy Crown Ratio",
                filename: "4_healthy_vs_non_healthy_percentage.png",
                url: "/api/drone/visualizations/4_healthy_vs_non_healthy_percentage.png",
                description: "Proportion of healthy green foliage vs stressed crowns.",
              },
              {
                id: "5_category_composition_by_threshold",
                title: "5. Category Composition Across Thresholds",
                filename: "5_category_composition_by_threshold.png",
                url: "/api/drone/visualizations/5_category_composition_by_threshold.png",
                description: "Migration between High, Moderate, and Low tiers under varying confidence.",
              },
              {
                id: "6_detection_confidence_by_class",
                title: "6. Detection Confidence Distribution by Class",
                filename: "6_detection_confidence_by_class.png",
                url: "/api/drone/visualizations/6_detection_confidence_by_class.png",
                description: "Box plot of model confidence across Healthy, Small, Yellow, Dead, and Grass.",
              },
            ]).map((chart) => (
              <div
                key={chart.id}
                className="drone-chart-card clickable"
                onClick={() => setSelectedChart(chart)}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === "Enter") setSelectedChart(chart); }}
              >
                <div className="chart-preview-wrap">
                  <img
                    src={chart.url}
                    alt={chart.title}
                    className="chart-preview-img"
                    loading="lazy"
                  />
                  <div className="chart-overlay-hint">
                    <Maximize2 size={18} />
                    <span>Expand Chart</span>
                  </div>
                </div>
                <div className="chart-info">
                  <h4>{chart.title}</h4>
                  <p>{chart.description}</p>
                  <span className="chart-filename-tag">{chart.filename}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Modal Lightbox */}
          {selectedChart && (
            <div className="modal-backdrop" onClick={() => setSelectedChart(null)}>
              <div className="modal-window chart-modal" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <div>
                    <h3>{selectedChart.title}</h3>
                    <p className="modal-sub">{selectedChart.description}</p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setSelectedChart(null)}
                    aria-label="Close chart modal"
                  >
                    <X size={20} />
                  </button>
                </div>
                <div className="modal-body-chart">
                  <img
                    src={selectedChart.url}
                    alt={selectedChart.title}
                    className="modal-full-img"
                  />
                </div>
                <div className="modal-footer">
                  <span className="file-origin-badge">
                    Artifact: drone/outputs/visualizations/{selectedChart.filename}
                  </span>
                  <a
                    href={selectedChart.url}
                    target="_blank"
                    rel="noreferrer"
                    className="button-secondary"
                  >
                    <ExternalLink size={13} /> Open in New Tab
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
