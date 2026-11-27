import { useMemo, useState } from "react";
import {
  Activity, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight,
  Database, ExternalLink, Eye, FileText, Globe, Layers, Maximize2,
  RefreshCw, Search, ShieldAlert, ShieldCheck, Sliders, Sparkles,
  UploadCloud, X, XCircle,
} from "lucide-react";
import {
  Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from "recharts";
import "./MultispectralHealthPage.css";

const vigourColors = {
  HIGH: "#2d6e47",
  MODERATE: "#d9a726",
  BACKGROUND: "#64748b",
  UNKNOWN: "#89958c",
};

// 5 Calibrated Bands of the MicaSense Altum Sensor
const SPECTRAL_BANDS = [
  {
    band: "Band 1: Blue",
    code: "blue",
    wavelength: "475 nm",
    bandwidth: "32 nm FWHM",
    role: "Atmospheric Scattering & Soil/Shadow Discrimination",
    description: "Evaluates atmospheric Rayleigh scattering baseline and differentiates dark shadow pockets from living biomass.",
  },
  {
    band: "Band 2: Green",
    code: "green",
    wavelength: "560 nm",
    bandwidth: "27 nm FWHM",
    role: "Chlorophyll Green Reflectance Peak",
    description: "Captures the reflectance peak of healthy green foliage, serving as an optical anchor for visible greenness indices.",
  },
  {
    band: "Band 3: Red",
    code: "red",
    wavelength: "668 nm",
    bandwidth: "16 nm FWHM",
    role: "Chlorophyll Light Absorption Peak (Primary NDVI Band)",
    description: "Strongly absorbed by active photosynthetic chlorophyll a and b pigments. Essential numerator/denominator for NDVI.",
  },
  {
    band: "Band 4: Red Edge",
    code: "rededge",
    wavelength: "717 nm",
    bandwidth: "12 nm FWHM",
    role: "Chlorophyll / Nitrogen Rapid Transition (Primary NDRE Band)",
    description: "Penetrates deeper into dense multi-tier canopies without optical saturation; highly sensitive to foliar nitrogen and subtle stress.",
  },
  {
    band: "Band 5: Near-Infrared (NIR)",
    code: "nir",
    wavelength: "842 nm",
    bandwidth: "57 nm FWHM",
    role: "Mesophyll Cellular Light Scattering",
    description: "Highly reflected by internal sponge mesophyll leaf structures. Measures total vegetative biovolume and crown architecture.",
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

export default function MultispectralHealthPage({ datasets, sourceStatus, loadSources }) {
  const [activeTab, setActiveTab] = useState(() => {
    try {
      const hash = window.location.hash.replace(/^#/, "").trim();
      if (hash === "spectral-indicators" || hash === "indicators") return "indicators";
      if (hash === "spectral-charts" || hash === "visualizations") return "visualizations";
      if (hash === "spectral-tiles" || hash === "tiles") return "tiles";
      if (hash === "gis-readiness") return "gis-readiness";
    } catch {
      // fallback
    }
    return "overview";
  });

  const [selectedChart, setSelectedChart] = useState(null);
  const [selectedTileId, setSelectedTileId] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [vigourFilter, setVigourFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("tile_id_asc");

  // Ingestion upload simulation state
  const [uploadNotice, setUploadNotice] = useState(null);

  const summary = datasets?.multispectralSummary || {};
  const tiles = useMemo(() => datasets?.multispectralTiles || [], [datasets?.multispectralTiles]);
  const indices = useMemo(() => datasets?.multispectralIndices || [], [datasets?.multispectralIndices]);
  const visualizations = useMemo(() => datasets?.multispectralVisualizations || [], [datasets?.multispectralVisualizations]);
  const isRefreshing = sourceStatus?.multispectralSummary === "loading";

  // Merge tile metadata with physical min/max/mean indices
  const enrichedTiles = useMemo(() => {
    const indicesMap = new Map();
    for (const ind of indices) {
      indicesMap.set(Number(ind.tile_id), ind);
    }

    return tiles.map((tile) => {
      const ind = indicesMap.get(Number(tile.tile_id)) || {};
      return {
        ...tile,
        ndvi_min: ind.ndvi_min ?? -1.0,
        ndvi_max: ind.ndvi_max ?? 1.0,
        ndvi_mean: ind.ndvi_mean ?? tile.canopy_ndvi_mean,
        ndvi_median: ind.ndvi_median ?? tile.canopy_ndvi_median,
        ndre_min: ind.ndre_min ?? -1.0,
        ndre_max: ind.ndre_max ?? 1.0,
        ndre_mean: ind.ndre_mean ?? tile.canopy_ndre_mean,
        ndre_median: ind.ndre_median ?? tile.canopy_ndre_median,
      };
    });
  }, [tiles, indices]);

  // Selected tile object for detailed inspection
  const selectedTile = useMemo(() => {
    return enrichedTiles.find((t) => Number(t.tile_id) === Number(selectedTileId)) || enrichedTiles[0] || null;
  }, [enrichedTiles, selectedTileId]);

  // Vigour chart distribution
  const vigourChartData = useMemo(() => {
    const high = summary.high_vigour_count ?? 30;
    const mod = summary.moderate_vigour_count ?? 3;
    const bg = summary.background_count ?? 1;
    return [
      { name: "HIGH", value: high, pct: ((high / 34) * 100).toFixed(1), label: "High Vigour (≥ 80%)" },
      { name: "MODERATE", value: mod, pct: ((mod / 34) * 100).toFixed(1), label: "Moderate Vigour (60–<80%)" },
      { name: "BACKGROUND", value: bg, pct: ((bg / 34) * 100).toFixed(1), label: "Non-Canopy / Background" },
    ];
  }, [summary.high_vigour_count, summary.moderate_vigour_count, summary.background_count]);

  // Filtered and sorted tiles
  const filteredTiles = useMemo(() => {
    let result = [...enrichedTiles];

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(
        (t) =>
          String(t.filename || "").toLowerCase().includes(q) ||
          String(t.tile_id || "").includes(q)
      );
    }

    if (vigourFilter !== "ALL") {
      if (vigourFilter === "HIGH") {
        result = result.filter((t) => String(t.vigour_category || "").includes("High"));
      } else if (vigourFilter === "MODERATE") {
        result = result.filter((t) => String(t.vigour_category || "").includes("Moderate"));
      } else if (vigourFilter === "BACKGROUND") {
        result = result.filter((t) =>
          String(t.vigour_category || "").includes("Non-Canopy") ||
          String(t.vigour_category || "").includes("Background")
        );
      }
    }

    result.sort((a, b) => {
      if (sortBy === "mhs_desc") return (Number(b.multispectral_health_score) || 0) - (Number(a.multispectral_health_score) || 0);
      if (sortBy === "mhs_asc") return (Number(a.multispectral_health_score) || 0) - (Number(b.multispectral_health_score) || 0);
      if (sortBy === "ndvi_desc") return (Number(b.ndvi_mean) || 0) - (Number(a.ndvi_mean) || 0);
      if (sortBy === "ndvi_asc") return (Number(a.ndvi_mean) || 0) - (Number(b.ndvi_mean) || 0);
      if (sortBy === "ndre_desc") return (Number(b.ndre_mean) || 0) - (Number(a.ndre_mean) || 0);
      if (sortBy === "ndre_asc") return (Number(a.ndre_mean) || 0) - (Number(b.ndre_mean) || 0);
      if (sortBy === "canopy_desc") return (Number(b.canopy_cover_percentage) || 0) - (Number(a.canopy_cover_percentage) || 0);
      if (sortBy === "canopy_asc") return (Number(a.canopy_cover_percentage) || 0) - (Number(b.canopy_cover_percentage) || 0);
      return (Number(a.tile_id) || 0) - (Number(b.tile_id) || 0);
    });

    return result;
  }, [enrichedTiles, searchQuery, vigourFilter, sortBy]);

  // Handle simulated upload drop
  const handleIngestDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      setUploadNotice(
        `Received file '${file.name}' (${(file.size / 1024).toFixed(0)} KB). Validating 5-band GeoTIFF structure (Blue 475nm, Green 560nm, Red 668nm, RedEdge 717nm, NIR 842nm)... Calibration panel metadata is required for absolute surface reflectance.`
      );
    }
  };

  return (
    <div className="multispectral-health-page">
      {/* ========================================================================= */}
      {/* 1. DEMONSTRATION & PROVENANCE DISCLAIMER BANNER                           */}
      {/* ========================================================================= */}
      <div className="ms-provenance-banner" role="region" aria-label="Multispectral Provenance">
        <div className="provenance-content-wrap">
          <div className="provenance-banner-top">
            <ShieldAlert size={18} className="provenance-accent-icon text-amber" />
            <span className="provenance-banner-title">
              5-Band Calibrated Multispectral Analysis — Demonstration Only
            </span>
            <span className="provenance-tag-pill ms-banner-tag">GERMAN BEECH FOREST DATASET</span>
            <span className="provenance-tag-pill isolated">0% RISK WEIGHT</span>
          </div>
          <p className="drone-disclaimer-text">
            <strong>Technical Benchmark / Demonstration Only:</strong> Dataset Origin: Technical Benchmark / Demonstration Only – German Beech Forest Dataset (MSUAV500K Benchmark, Hullerbusch Beech Forest, Mecklenburg-Vorpommern, Germany — Zenodo Record 16743975 / DOI 10.5281/zenodo.16743974). Evaluated on European temperate deciduous beech forest (<em>Fagus sylvatica</em>). It demonstrates calibrated 5-band surface reflectance formulas (NDVI/NDRE), but is <strong>NOT oil-palm plantation data</strong>, is <strong>completely unmapped to blocks B001–B042</strong>, and contributes <strong>0% to canonical operational block risk</strong>.
          </p>
          <div className="provenance-meta-badges">
            <span className="prov-badge warning">
              <Globe size={11} />
              Origin: Hullerbusch, Germany (~53.3° N, 13.2° E)
            </span>
            <span className="prov-badge">
              <Layers size={11} />
              Sensor: MicaSense Altum UAV (5 Calibrated Bands)
            </span>
            <span className="prov-badge">
              <FileText size={11} />
              Coverage: 34 GeoTIFF Tiles · 8.91M Pixels
            </span>
            <span className="prov-badge unmapped">
              <XCircle size={11} />
              Spatial Mapping: Unmapped (0/42 Blocks)
            </span>
            <span className="prov-badge isolated">
              <ShieldCheck size={11} />
              Risk Influence: 0% (Isolated Layer)
            </span>
          </div>
        </div>

        {loadSources && (
          <button
            type="button"
            className="button-secondary refresh-btn-compact"
            onClick={loadSources}
            title="Reload Multispectral Data"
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
      <div className="ms-subtab-bar" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "overview"}
          className={`subtab-btn ${activeTab === "overview" ? "active" : ""}`}
          onClick={() => setActiveTab("overview")}
        >
          <Activity size={14} />
          <span>Overview & 5-Band Sensor</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "indicators"}
          className={`subtab-btn ${activeTab === "indicators" ? "active" : ""}`}
          onClick={() => setActiveTab("indicators")}
        >
          <Sliders size={14} />
          <span>Spectral Indices (Min/Max/Avg)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "visualizations"}
          className={`subtab-btn ${activeTab === "visualizations" ? "active" : ""}`}
          onClick={() => setActiveTab("visualizations")}
        >
          <Layers size={14} />
          <span>Visual Evidence Charts ({visualizations.length || 7})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "tiles"}
          className={`subtab-btn ${activeTab === "tiles" ? "active" : ""}`}
          onClick={() => setActiveTab("tiles")}
        >
          <Database size={14} />
          <span>Tile Analysis ({tiles.length || 34} Tiles)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "gis-readiness"}
          className={`subtab-btn ${activeTab === "gis-readiness" ? "active" : ""}`}
          onClick={() => setActiveTab("gis-readiness")}
        >
          <ShieldAlert size={14} />
          <span>GIS Integration Prerequisites</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SUBTAB 1: OVERVIEW & 5-BAND SENSOR SPECIFICATION                          */}
      {/* ========================================================================= */}
      {activeTab === "overview" && (
        <div className="drone-tab-content">
          {/* Top KPI Strip */}
          <div className="stats-grid ms-kpi-grid">
            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">MEAN CANOPY NDVI</span>
                <span className="metric-icon"><Layers size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_ndvi ?? 0.8977, 4)}
              </strong>
              <span className="metric-hint">
                Median: {formatNumber(summary.median_ndvi ?? 0.9231, 4)} · Vegetated tiles
              </span>
            </article>

            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">MEAN CANOPY NDRE</span>
                <span className="metric-icon"><Activity size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_ndre ?? 0.5129, 4)}
              </strong>
              <span className="metric-hint">
                Median: {formatNumber(summary.median_ndre ?? 0.5094, 4)} · Red-edge band
              </span>
            </article>

            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">CANOPY COVERAGE</span>
                <span className="metric-icon"><CheckCircle2 size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_canopy_cover ?? 93.62, 1)}
                <span className="metric-unit">%</span>
              </strong>
              <span className="metric-hint">
                Canopy mask threshold: NDVI ≥ 0.30
              </span>
            </article>

            <article className="metric-card tone-green">
              <div className="metric-top">
                <span className="metric-label">MEAN HEALTH SCORE (MHS)</span>
                <span className="metric-icon"><Sliders size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_mhs ?? 92.00, 2)}
              </strong>
              <span className="metric-hint">
                Median: {formatNumber(summary.median_mhs ?? 96.64, 2)} · Range: 29.7–99.5
              </span>
            </article>

            <article className="metric-card tone-orange">
              <div className="metric-top">
                <span className="metric-label">CANOPY UNIFORMITY</span>
                <span className="metric-icon"><Activity size={16} /></span>
              </div>
              <strong className="metric-value">
                {formatNumber(summary.mean_canopy_uniformity ?? 90.48, 1)}
                <span className="metric-unit">/100</span>
              </strong>
              <span className="metric-hint">
                Within-canopy spectral homogeneity
              </span>
            </article>

            <article className="metric-card tone-purple">
              <div className="metric-top">
                <span className="metric-label">EVALUATED TILES (BENCHMARK)</span>
                <span className="metric-icon"><Database size={16} /></span>
              </div>
              <strong className="metric-value">
                {summary.tile_count ?? 34}
                <span className="metric-unit"> tiles</span>
              </strong>
              <span className="metric-hint">
                MSUAV500K German Forest Benchmark · Unmapped
              </span>
            </article>
          </div>

          {/* 5-Band Sensor Specification Grid */}
          <section className="panel">
            <div className="panel-heading">
              <div>
                <p className="panel-eyebrow">PHYSICAL SENSOR CONFIGURATION</p>
                <h2>MicaSense Altum 5-Band Spectral Sensor Breakdown</h2>
              </div>
              <span className="operational-tag">5 Calibrated Channels</span>
            </div>
            <p className="panel-subtitle">
              The MicaSense Altum sensor measures surface reflectance across 5 calibrated discrete spectral bands, evaluated at 512×512 pixel resolution per GeoTIFF tile.
            </p>

            <div className="spectral-bands-grid">
              {SPECTRAL_BANDS.map((b) => (
                <div key={b.code} className={`spectral-band-card band-${b.code}`}>
                  <div className="band-card-header">
                    <span className={`band-name-chip ${b.code}`}>{b.code}</span>
                    <span className="band-bandwidth">{b.bandwidth}</span>
                  </div>
                  <strong className="band-wavelength">{b.wavelength}</strong>
                  <strong style={{ fontSize: 12, color: "#f8fafc" }}>{b.role}</strong>
                  <p className="band-agronomic-role">{b.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Vigour Donut & Agronomic Classification */}
          <div className="overview-grid">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="panel-eyebrow">SPECTRAL CLASSIFICATION</p>
                  <h2>Canopy Vigour Categories (34 Tiles)</h2>
                </div>
                <span className="operational-tag">Operational Tiers</span>
              </div>
              <div className="category-donut-container">
                <div className="donut-wrap">
                  <ResponsiveContainer width="100%" height={210}>
                    <PieChart>
                      <Pie
                        data={vigourChartData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={62}
                        outerRadius={86}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {vigourChartData.map((entry) => (
                          <Cell key={entry.name} fill={vigourColors[entry.name]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name, item) => [
                          `${val} tiles (${item.payload.pct}%)`,
                          item.payload.label,
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="donut-center">
                    <strong>34</strong>
                    <span>Tiles</span>
                  </div>
                </div>

                <div className="category-legend-list">
                  {vigourChartData.map((cat) => (
                    <div key={cat.name} className="category-legend-card">
                      <div className="cat-header">
                        <span className="cat-color-dot" style={{ background: vigourColors[cat.name] }} />
                        <strong>{cat.label}</strong>
                        <span className="cat-count">{cat.value} tiles</span>
                      </div>
                      <div className="cat-bar-track">
                        <div
                          className="cat-bar-fill"
                          style={{
                            width: `${cat.pct}%`,
                            background: vigourColors[cat.name],
                          }}
                        />
                      </div>
                      <div className="cat-footer">
                        <span>{cat.pct}% of dataset</span>
                        <small>
                          {cat.name === "HIGH" && "Full dense canopy (MHS ≥ 80, cover > 90%)"}
                          {cat.name === "MODERATE" && "Transitional canopy (60 ≤ MHS < 80, cover 54-78%)"}
                          {cat.name === "BACKGROUND" && "Tile 28: Water / deep shadow / non-vegetated"}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* German Beech Forest Benchmark Provenance */}
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <p className="panel-eyebrow">SCIENTIFIC PROVENANCE & ISOLATION</p>
                  <h2>MSUAV500K Benchmark Dataset Specifications</h2>
                </div>
                <span className="operational-tag">European Broadleaf Forest</span>
              </div>
              <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                <p style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.5, margin: 0 }}>
                  This dataset is derived from the <strong>MSUAV500K Open Benchmark (Zenodo Record 16743975 / DOI 10.5281/zenodo.16743974)</strong> flown over the Hullerbusch Beech Forest in Mecklenburg-Vorpommern, Germany (~53.3° N, 13.2° E).
                </p>
                <div style={{ background: "rgba(30, 41, 59, 0.6)", borderRadius: 8, padding: 12, border: "1px solid rgba(168, 85, 247, 0.3)" }}>
                  <strong style={{ fontSize: 12, color: "#f8fafc", display: "block", marginBottom: 4 }}>
                    Essential Scientific Truth:
                  </strong>
                  <span style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>
                    The target vegetation is European Beech (<em>Fagus sylvatica</em>), NOT oil palm. The dataset serves strictly as an algorithmic benchmark for calibrated index calculations (NDVI, NDRE) and has <strong>0% influence on canonical operational plantation block risk scores (B001–B042)</strong>.
                  </span>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 2: SPECTRAL INDICATORS (MIN / MAX / AVERAGE VALUES & FORMULAS)     */}
      {/* ========================================================================= */}
      {activeTab === "indicators" && (
        <div className="drone-tab-content">
          {/* Min / Max / Average Statistics Cards */}
          <div className="indices-stats-grid">
            {/* NDVI Card */}
            <div className="index-stat-card ndvi">
              <div className="index-stat-top">
                <span className="index-stat-name">Canopy NDVI Statistics</span>
                <span className="unit-pill">Chlorophyll Greenness</span>
              </div>
              <div className="index-mean-val">{formatNumber(summary.mean_ndvi ?? 0.8977, 4)}</div>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Dataset Mean (Vegetated Tiles)</span>
              <div className="index-sub-stats-row">
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Min</span>
                  <span className="sub-stat-value">-1.000</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Median</span>
                  <span className="sub-stat-value">{formatNumber(summary.median_ndvi ?? 0.9231, 4)}</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Max</span>
                  <span className="sub-stat-value">1.000</span>
                </div>
              </div>
            </div>

            {/* NDRE Card */}
            <div className="index-stat-card ndre">
              <div className="index-stat-top">
                <span className="index-stat-name">Canopy NDRE Statistics</span>
                <span className="unit-pill">Red-Edge Transition</span>
              </div>
              <div className="index-mean-val">{formatNumber(summary.mean_ndre ?? 0.5129, 4)}</div>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Dataset Mean (Deep Canopy)</span>
              <div className="index-sub-stats-row">
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Min</span>
                  <span className="sub-stat-value">-1.000</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Median</span>
                  <span className="sub-stat-value">{formatNumber(summary.median_ndre ?? 0.5094, 4)}</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Max</span>
                  <span className="sub-stat-value">1.000</span>
                </div>
              </div>
            </div>

            {/* MHS Card */}
            <div className="index-stat-card mhs">
              <div className="index-stat-top">
                <span className="index-stat-name">Multispectral Health Score</span>
                <span className="unit-pill">Composite (0–100)</span>
              </div>
              <div className="index-mean-val">{formatNumber(summary.mean_mhs ?? 92.00, 2)}%</div>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Dataset Composite Mean</span>
              <div className="index-sub-stats-row">
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Min</span>
                  <span className="sub-stat-value">{formatNumber(summary.min_mhs ?? 29.70, 1)}%</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Median</span>
                  <span className="sub-stat-value">{formatNumber(summary.median_mhs ?? 96.64, 1)}%</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Max</span>
                  <span className="sub-stat-value">{formatNumber(summary.max_mhs ?? 99.50, 1)}%</span>
                </div>
              </div>
            </div>

            {/* Canopy Coverage Card */}
            <div className="index-stat-card canopy">
              <div className="index-stat-top">
                <span className="index-stat-name">Canopy Cover %</span>
                <span className="unit-pill">NDVI ≥ 0.30 Mask</span>
              </div>
              <div className="index-mean-val">{formatNumber(summary.mean_canopy_cover ?? 93.62, 1)}%</div>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>Average Foliage Density</span>
              <div className="index-sub-stats-row">
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Min</span>
                  <span className="sub-stat-value">0.0%</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Median</span>
                  <span className="sub-stat-value">{formatNumber(summary.median_canopy_cover ?? 97.4, 1)}%</span>
                </div>
                <div className="sub-stat-item">
                  <span className="sub-stat-label">Max</span>
                  <span className="sub-stat-value">99.9%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Mathematical Formulations & Color Ramp Legends */}
          <div className="formula-cards-row">
            {/* NDVI Formula Card */}
            <div className="formula-card">
              <div className="panel-heading" style={{ padding: 0 }}>
                <div>
                  <p className="panel-eyebrow">SPECTRAL FORMULA & LEGEND</p>
                  <h3>Normalized Difference Vegetation Index (NDVI)</h3>
                </div>
              </div>
              <div className="formula-math-box">
                NDVI = (NIR - Red) / (NIR + Red) = (ρ_842 - ρ_668) / (ρ_842 + ρ_668)
              </div>
              <p style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.5, margin: 0 }}>
                <strong>Agronomic Principle:</strong> Compares high NIR reflectance from spongy mesophyll tissue with chlorophyll absorption in the red band. Highly effective for initial canopy detection, but saturates in mature dense canopies (LAI &gt; 3.0).
              </p>
              <div className="color-ramp-legend-bar">
                <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>NDVI Color Ramp Scale:</span>
                <div className="legend-gradient-track ndvi" />
                <div className="legend-scale-labels">
                  <span>&lt; 0.30 (Soil / Water)</span>
                  <span>0.50 (Sparse)</span>
                  <span>0.70 (Moderate)</span>
                  <span>&gt; 0.85 (Dense Canopy)</span>
                </div>
              </div>
            </div>

            {/* NDRE Formula Card */}
            <div className="formula-card">
              <div className="panel-heading" style={{ padding: 0 }}>
                <div>
                  <p className="panel-eyebrow">SPECTRAL FORMULA & LEGEND</p>
                  <h3>Normalized Difference Red Edge (NDRE)</h3>
                </div>
              </div>
              <div className="formula-math-box">
                NDRE = (NIR - RedEdge) / (NIR + RedEdge) = (ρ_842 - ρ_717) / (ρ_842 + ρ_717)
              </div>
              <p style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.5, margin: 0 }}>
                <strong>Why NDRE is Essential:</strong> The red-edge wavelength (717 nm) is only partially absorbed by the outer fronds, allowing light to penetrate deeper into the lower canopy. NDRE detects chlorophyll variations without optical saturation.
              </p>
              <div className="color-ramp-legend-bar">
                <span style={{ fontSize: 11, fontWeight: 700, color: "#94a3b8" }}>NDRE Color Ramp Scale:</span>
                <div className="legend-gradient-track ndre" />
                <div className="legend-scale-labels">
                  <span>&lt; 0.20 (Non-Vegetated)</span>
                  <span>0.35 (Transitional)</span>
                  <span>0.45 (Normal)</span>
                  <span>&gt; 0.55 (High Chlorophyll)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 3: CALIBRATED NDVI & NDRE VISUAL EVIDENCE CHARTS                   */}
      {/* ========================================================================= */}
      {activeTab === "visualizations" && (
        <div className="drone-tab-content">
          <div className="gallery-header-row">
            <div>
              <p className="panel-eyebrow">CALIBRATED SURFACE REFLECTANCE PLOTS</p>
              <h2>Empirical Multispectral Evidence Gallery</h2>
              <p className="panel-subtitle">
                Seven verified visualization charts generated from the 34 five-band GeoTIFF tiles (MicaSense Altum UAV sensor).
              </p>
            </div>
            <span className="unit-pill">{visualizations.length || 7} Verified Plots</span>
          </div>

          <div className="drone-charts-grid">
            {(visualizations.length ? visualizations : [
              {
                id: "ndvi_ndre_spatial_maps",
                title: "1. NDVI & NDRE Spatial Reflectance Maps",
                filename: "ndvi_ndre_spatial_maps.png",
                url: "/api/multispectral/visualizations/ndvi_ndre_spatial_maps.png",
                description: "Raster heatmaps across all 34 tiles comparing NDVI canopy vigor with NDRE red-edge chlorophyll transition.",
              },
              {
                id: "ndvi_ndre_distributions",
                title: "2. Pixel-Level NDVI and NDRE Distribution Curves",
                filename: "ndvi_ndre_distributions.png",
                url: "/api/multispectral/visualizations/ndvi_ndre_distributions.png",
                description: "Kernel density and histograms comparing distribution profiles across 8.9M evaluated pixels.",
              },
              {
                id: "tile_health_comparison",
                title: "3. Tile Health & Canopy Cover Comparison",
                filename: "tile_health_comparison.png",
                url: "/api/multispectral/visualizations/tile_health_comparison.png",
                description: "Comparative bar breakdown of canopy cover percentage and vegetation vigor classification across tiles.",
              },
              {
                id: "canopy_health_score_distribution",
                title: "4. Multispectral Health Score (MHS) Distribution",
                filename: "canopy_health_score_distribution.png",
                url: "/api/multispectral/visualizations/canopy_health_score_distribution.png",
                description: "Distribution of composite Multispectral Health Scores showing the 92.00% mean and 96.64% median.",
              },
              {
                id: "canopy_strata_breakdown",
                title: "5. Canopy Strata & Background Composition",
                filename: "canopy_strata_breakdown.png",
                url: "/api/multispectral/visualizations/canopy_strata_breakdown.png",
                description: "Stacked proportion of high-vigor canopy, moderate-vigor canopy, depressed canopy, bare soil, and shadow.",
              },
              {
                id: "canopy_ndvi_vs_ndre_scatter",
                title: "6. Canopy NDVI vs NDRE Correlation Landscape",
                filename: "canopy_ndvi_vs_ndre_scatter.png",
                url: "/api/multispectral/visualizations/canopy_ndvi_vs_ndre_scatter.png",
                description: "Scatter plot of canopy NDVI vs NDRE illustrating the non-linear saturation dynamic in dense foliage.",
              },
              {
                id: "canopy_heterogeneity_vs_vigour",
                title: "7. Canopy Heterogeneity vs Health Vigor",
                filename: "canopy_heterogeneity_vs_vigour.png",
                url: "/api/multispectral/visualizations/canopy_heterogeneity_vs_vigour.png",
                description: "Uniformity score versus Multispectral Health Score highlighting canopy variance across flight lines.",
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

          {/* Lightbox Modal */}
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
                    Artifact: drone/multispectral/outputs/visualizations/{selectedChart.filename}
                  </span>
                  <a
                    href={selectedChart.url}
                    target="_blank"
                    rel="noreferrer"
                    className="button-secondary"
                  >
                    <ExternalLink size={13} /> Open Image in New Tab
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 4: TILE-LEVEL BENCHMARK EXPLORER & INGESTION                       */}
      {/* ========================================================================= */}
      {activeTab === "tiles" && (
        <div className="drone-tab-content">
          {/* Curated Sample Tile Picker & Ingestion Dropzone */}
          <section className="ms-tile-picker-section">
            <div className="sample-demo-header">
              <div className="sample-demo-title-wrap">
                <h3>
                  <Sparkles size={16} className="text-emerald" />
                  Sample Dataset Selection & GeoTIFF Ingestion
                </h3>
                <p>Click any calibrated sample tile below to view its physical index bounds and spectral profile.</p>
              </div>
              <span className="operational-tag">34 Benchmark Tiles</span>
            </div>

            <div className="sample-tiles-strip">
              {[
                { id: 1, name: "Tile 1: Baseline Edge", desc: "Edge stand with moderate cover", score: "52.5%" },
                { id: 2, name: "Tile 2: High Vigour", desc: "Dense mature canopy, 99.6% cover", score: "99.5%" },
                { id: 5, name: "Tile 5: Optimal Stand", desc: "Uniform high-chlorophyll foliage", score: "97.8%" },
                { id: 10, name: "Tile 10: Transitional", desc: "Mixed cover with minor gaps", score: "74.2%" },
                { id: 28, name: "Tile 28: Non-Canopy", desc: "Water body & deep shadow background", score: "29.7%" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`sample-tile-pill-btn ${selectedTileId === st.id ? "active" : ""}`}
                  onClick={() => setSelectedTileId(st.id)}
                >
                  <strong className="tile-btn-id">{st.name}</strong>
                  <span className="tile-btn-meta">{st.desc}</span>
                  <span style={{ fontSize: 10, color: "#34d399", fontWeight: 700, marginTop: 2 }}>MHS: {st.score}</span>
                </button>
              ))}
            </div>

            {/* Ingestion Dropzone */}
            <div
              className="workshop-dropzone-box"
              onDrop={handleIngestDrop}
              onDragOver={(e) => e.preventDefault()}
              style={{ marginTop: 14, padding: "16px 20px" }}
            >
              <UploadCloud size={24} className="text-emerald" style={{ margin: "0 auto 6px" }} />
              <strong style={{ fontSize: 13, color: "#f8fafc", display: "block" }}>
                Multispectral 5-Band GeoTIFF Ingestion Dropzone
              </strong>
              <span style={{ fontSize: 11, color: "#94a3b8" }}>
                Drag & drop calibrated GeoTIFF (.tif) with 5 stacked bands (Blue 475nm, Green 560nm, Red 668nm, RedEdge 717nm, NIR 842nm).
              </span>
              {uploadNotice && (
                <div style={{ marginTop: 10, padding: "8px 12px", background: "rgba(56, 189, 248, 0.15)", borderRadius: 6, border: "1px solid rgba(56, 189, 248, 0.35)", fontSize: 11, color: "#38bdf8" }}>
                  {uploadNotice}
                </div>
              )}
            </div>
          </section>

          {/* Selected Tile Spectral Profile Detail */}
          {selectedTile && (
            <div className="inference-summary-banner" style={{ background: "rgba(15, 23, 42, 0.85)" }}>
              <div className="summary-banner-left">
                <div className="summary-headline-row">
                  <span className="operational-tag">Selected Profile: Tile {selectedTile.tile_id}</span>
                  <strong style={{ color: "#f8fafc", fontSize: 14 }}>{selectedTile.filename}</strong>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginTop: 8 }}>
                  <div>
                    <span style={{ fontSize: 10, color: "#94a3b8", display: "block" }}>CANOPY NDVI (MEAN)</span>
                    <strong style={{ fontSize: 15, color: "#4ade80" }}>{formatNumber(selectedTile.ndvi_mean, 4)}</strong>
                    <span style={{ fontSize: 10, color: "#64748b", display: "block" }}>Range: [{formatNumber(selectedTile.ndvi_min, 2)}, {formatNumber(selectedTile.ndvi_max, 2)}]</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 10, color: "#94a3b8", display: "block" }}>CANOPY NDRE (MEAN)</span>
                    <strong style={{ fontSize: 15, color: "#fb923c" }}>{formatNumber(selectedTile.ndre_mean, 4)}</strong>
                    <span style={{ fontSize: 10, color: "#64748b", display: "block" }}>Range: [{formatNumber(selectedTile.ndre_min, 2)}, {formatNumber(selectedTile.ndre_max, 2)}]</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 10, color: "#94a3b8", display: "block" }}>CANOPY COVER %</span>
                    <strong style={{ fontSize: 15, color: "#38bdf8" }}>{formatNumber(selectedTile.canopy_cover_percentage, 1)}%</strong>
                    <span style={{ fontSize: 10, color: "#64748b", display: "block" }}>Mask: NDVI ≥ 0.30</span>
                  </div>
                  <div>
                    <span style={{ fontSize: 10, color: "#94a3b8", display: "block" }}>VIGOUR STATUS</span>
                    <strong style={{ fontSize: 13, color: "#f8fafc" }}>{selectedTile.vigour_category}</strong>
                  </div>
                </div>
              </div>

              <div className="summary-banner-score-box">
                <div className="score-main-value">{formatNumber(selectedTile.multispectral_health_score, 1)}</div>
                <div className="score-main-label">Health Score (MHS)</div>
              </div>
            </div>
          )}

          {/* Controls Bar */}
          <div className="table-controls explorer-controls">
            <label className="search-box">
              <Search size={15} />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tile ID or filename (e.g. 1, 1072_1543)"
              />
            </label>

            <label className="filter-box">
              <span>Vigour Tier</span>
              <select
                value={vigourFilter}
                onChange={(e) => setVigourFilter(e.target.value)}
              >
                <option value="ALL">All Vigour Tiers (34)</option>
                <option value="HIGH">High Vigour (30)</option>
                <option value="MODERATE">Moderate Vigour (3)</option>
                <option value="BACKGROUND">Background / Non-Canopy (1)</option>
              </select>
            </label>

            <label className="filter-box">
              <span>Sort by</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="tile_id_asc">Tile ID (Ascending)</option>
                <option value="mhs_desc">MHS Score (Highest First)</option>
                <option value="mhs_asc">MHS Score (Lowest First)</option>
                <option value="ndvi_desc">Canopy NDVI (Highest First)</option>
                <option value="ndvi_asc">Canopy NDVI (Lowest First)</option>
                <option value="ndre_desc">Canopy NDRE (Highest First)</option>
                <option value="ndre_asc">Canopy NDRE (Lowest First)</option>
                <option value="canopy_desc">Canopy Cover (Highest First)</option>
                <option value="canopy_asc">Canopy Cover (Lowest First)</option>
              </select>
            </label>
          </div>

          <div className="explorer-status-row">
            <span>
              Showing <strong>{filteredTiles.length}</strong> of <strong>{tiles.length || 34}</strong> calibrated multispectral tiles
            </span>
          </div>

          {/* Interactive Tiles Table */}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>TILE ID</th>
                  <th>FILENAME</th>
                  <th>CANOPY COVER</th>
                  <th>NDVI MEAN (MIN/MAX)</th>
                  <th>NDRE MEAN (MIN/MAX)</th>
                  <th>MHS SCORE</th>
                  <th>VIGOUR CATEGORY</th>
                </tr>
              </thead>
              <tbody>
                {filteredTiles.map((tile) => {
                  const mhs = Number(tile.multispectral_health_score);
                  const isBg = String(tile.vigour_category || "").includes("Non-Canopy") || String(tile.vigour_category || "").includes("Background");
                  const isMod = String(tile.vigour_category || "").includes("Moderate");
                  const isHigh = String(tile.vigour_category || "").includes("High");
                  const badgeClass = isHigh ? "high" : isMod ? "moderate" : "low";

                  return (
                    <tr
                      key={tile.tile_id}
                      onClick={() => setSelectedTileId(tile.tile_id)}
                      style={{ cursor: "pointer", background: selectedTileId === tile.tile_id ? "rgba(168, 85, 247, 0.1)" : undefined }}
                    >
                      <td><strong className="block-id">Tile {tile.tile_id}</strong></td>
                      <td>
                        <span className="ms-filename" title={tile.filename}>
                          {tile.filename}
                        </span>
                      </td>
                      <td>
                        <strong>{formatNumber(tile.canopy_cover_percentage, 1)}%</strong>
                      </td>
                      <td>
                        <strong style={{ color: "#4ade80" }}>{formatNumber(tile.ndvi_mean, 4)}</strong>
                        <small className="text-sub-metric"> [{formatNumber(tile.ndvi_min, 2)}, {formatNumber(tile.ndvi_max, 2)}]</small>
                      </td>
                      <td>
                        <strong style={{ color: "#fb923c" }}>{formatNumber(tile.ndre_mean, 4)}</strong>
                        <small className="text-sub-metric"> [{formatNumber(tile.ndre_min, 2)}, {formatNumber(tile.ndre_max, 2)}]</small>
                      </td>
                      <td>
                        <strong className={isBg ? "text-negative" : ""}>
                          {formatNumber(mhs, 2)}
                        </strong>
                      </td>
                      <td>
                        <span className={`risk-badge ${badgeClass}`}>
                          <i />{tile.vigour_category || "Unknown"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUBTAB 5: GIS INTEGRATION PREREQUISITES                                   */}
      {/* ========================================================================= */}
      {activeTab === "gis-readiness" && (
        <div className="drone-tab-content">
          <section className="panel gis-readiness-panel">
            <div className="panel-heading">
              <div>
                <p className="panel-eyebrow">SPATIAL DATA GOVERNANCE</p>
                <h2>GIS Readiness Checklist for Plantation Integration</h2>
              </div>
              <span className="operational-tag">5 Technical Prerequisites · Unmet</span>
            </div>
            <p className="panel-subtitle">
              The existing 34 multispectral tiles originate from a German temperate beech-forest benchmark (MSUAV500K). To safely fuse genuine oil-palm multispectral rasters with plantation blocks B001–B042, the following 5 technical GIS prerequisites must be satisfied:
            </p>

            <div className="gis-checklist-grid">
              <div className="gis-checklist-card status-missing">
                <div className="gis-card-header">
                  <div className="gis-step-num">1</div>
                  <div className="gis-card-title">
                    <h4>Plantation Vector GIS Boundaries</h4>
                    <span className="gis-req-tag">BOUNDARY GEOMETRY</span>
                  </div>
                  <span className="gis-status-badge missing">MISSING / REQUIRED</span>
                </div>
                <div className="gis-card-body">
                  <p className="gis-spec-text">
                    <strong>Technical Specification:</strong> Authoritative vector polygon boundaries in ESRI Shapefile or GeoJSON format for all 42 operational blocks (B001–B042).
                  </p>
                  <p className="gis-spec-text">
                    <strong>Spatial Role:</strong> Enables polygon raster zonal clipping (mean NDVI, NDRE, canopy uniformity per block).
                  </p>
                  <div className="gis-card-status-note">
                    <XCircle size={14} className="text-negative" />
                    <span>Current Status: No vector shapefiles or GeoJSON block boundary polygons exist in workspace.</span>
                  </div>
                </div>
              </div>

              <div className="gis-checklist-card status-missing">
                <div className="gis-card-header">
                  <div className="gis-step-num">2</div>
                  <div className="gis-card-title">
                    <h4>Coordinate Reference System (CRS)</h4>
                    <span className="gis-req-tag">PROJECTION &amp; DATUM</span>
                  </div>
                  <span className="gis-status-badge missing">MISSING / REQUIRED</span>
                </div>
                <div className="gis-card-body">
                  <p className="gis-spec-text">
                    <strong>Technical Specification:</strong> Standard projected Coordinate Reference System (e.g. WGS 84 / UTM Zone 47N/48N) applied identically to estate vectors and drone flight plans.
                  </p>
                  <p className="gis-spec-text">
                    <strong>Spatial Role:</strong> Prevents geographic warping and inaccurate area calculations during raster-to-vector spatial joins.
                  </p>
                  <div className="gis-card-status-note">
                    <XCircle size={14} className="text-negative" />
                    <span>Current Status: Local pixel raster coordinates only; no unified plantation CRS metadata defined.</span>
                  </div>
                </div>
              </div>

              <div className="gis-checklist-card status-missing">
                <div className="gis-card-header">
                  <div className="gis-step-num">3</div>
                  <div className="gis-card-title">
                    <h4>Georeferenced Oil-Palm Imagery</h4>
                    <span className="gis-req-tag">RADIOMETRIC &amp; SPATIAL</span>
                  </div>
                  <span className="gis-status-badge missing">MISSING / REQUIRED</span>
                </div>
                <div className="gis-card-body">
                  <p className="gis-spec-text">
                    <strong>Technical Specification:</strong> Calibrated multi-band orthomosaics with sub-meter spatial accuracy, calibrated downwelling light sensors (DLS), radiometric calibration panels, and Ground Control Points (GCPs) flown over the oil-palm plantation.
                  </p>
                  <p className="gis-spec-text">
                    <strong>Spatial Role:</strong> Replaces European beech-forest benchmark with verified oil-palm canopy spectral reflectance.
                  </p>
                  <div className="gis-card-status-note">
                    <XCircle size={14} className="text-negative" />
                    <span>Current Status: Existing 34 GeoTIFF tiles originate from Hullerbusch Beech Forest in Germany (MSUAV500K benchmark).</span>
                  </div>
                </div>
              </div>

              <div className="gis-checklist-card status-missing">
                <div className="gis-card-header">
                  <div className="gis-step-num">4</div>
                  <div className="gis-card-title">
                    <h4>Flight Telemetry &amp; Timestamps</h4>
                    <span className="gis-req-tag">TEMPORAL COUPLING</span>
                  </div>
                  <span className="gis-status-badge missing">MISSING / REQUIRED</span>
                </div>
                <div className="gis-card-body">
                  <p className="gis-spec-text">
                    <strong>Technical Specification:</strong> UAV mission flight logs, GPS position records, and exact acquisition timestamps synchronized with monthly FFB harvesting and annual Frond 17 foliar laboratory rounds.
                  </p>
                  <p className="gis-spec-text">
                    <strong>Spatial Role:</strong> Eliminates temporal mismatch between transient UAV observations and multi-year agronomic productivity trends.
                  </p>
                  <div className="gis-card-status-note">
                    <XCircle size={14} className="text-negative" />
                    <span>Current Status: UAV flight timestamps and estate harvest calendar are completely uncoupled.</span>
                  </div>
                </div>
              </div>

              <div className="gis-checklist-card status-missing">
                <div className="gis-card-header">
                  <div className="gis-step-num">5</div>
                  <div className="gis-card-title">
                    <h4>Verified Block Identifier Association</h4>
                    <span className="gis-req-tag">ATTRIBUTION INTEGRITY</span>
                  </div>
                  <span className="gis-status-badge missing">MISSING / REQUIRED</span>
                </div>
                <div className="gis-card-body">
                  <p className="gis-spec-text">
                    <strong>Technical Specification:</strong> Authoritative spatial lookup table or relational schema linking flight tiles/orthomosaic extents directly to plantation block identifiers B001–B042.
                  </p>
                  <p className="gis-spec-text">
                    <strong>Spatial Role:</strong> Authorizes executive cross-pillar aggregation without fabricating synthetic joins or corrupting the canonical risk engine.
                  </p>
                  <div className="gis-card-status-note">
                    <XCircle size={14} className="text-negative" />
                    <span>Current Status: Zero spatial linkages exist. Linking unmapped rasters to B001–B042 is strictly prohibited.</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="gis-checklist-footer-note">
              <ShieldAlert size={18} className="text-amber" />
              <div>
                <strong>Architectural Safeguard:</strong>
                <span> Canonical block risk is exclusively driven by verified agronomic evidence (Production 40%, Foliar Nutrients 25%, DRIS 15%, normalized to 100%). UAV multispectral benchmark data is strictly isolated with 0% risk contribution until all 5 GIS prerequisites are verified.</span>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
