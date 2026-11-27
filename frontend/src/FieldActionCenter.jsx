import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ClipboardCheck, CheckCircle2, Clock3, AlertTriangle, ShieldAlert,
  Sparkles, Plus, Search, Filter, ArrowRight, Lock, User, Calendar,
  CheckSquare, RefreshCw, FileText, X, ChevronRight, Info, Layers,
  UserCheck, Shield, Check, RotateCcw, ExternalLink
} from "lucide-react";
import "./FieldActionCenter.css";

const STORAGE_KEY = "palm-ai-field-action-status-v2";
const statusOptions = ["OPEN", "IN REVIEW", "VERIFYING IN FIELD", "COMPLETED"];
const priorityOptions = ["CRITICAL", "ELEVATED", "ROUTINE"];

function safeNum(value, fallback = null) {
  if (value == null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function fmt(value, digits = 1, fallback = "N/A") {
  const n = safeNum(value);
  if (n == null) return fallback;
  return n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function naturalSortKey(bid) {
  const match = String(bid || "").match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

export default function FieldActionCenter({
  datasets,
  currentUser = null,
  authToken = null,
  onOpenLogin = null,
  onNavigateBlock = null,
}) {
  const isAuthenticated = Boolean(authToken && currentUser && authToken !== "public-session");
  const userRole = currentUser?.role || "PUBLIC";
  const canManageTasks = isAuthenticated && (userRole === "ADMIN" || userRole === "MANAGER");
  const isWorker = isAuthenticated && userRole === "WORKER";

  // Navigation tab state: "recommended", "assigned", "inprogress", "completed"
  const [activeTab, setActiveTab] = useState("recommended");

  // Operational Database Tasks State
  const [dbTasks, setDbTasks] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [taskFetchError, setTaskFetchError] = useState(null);

  // Users list for task assignment (Managers/Admins)
  const [usersList, setUsersList] = useState([]);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [blockFilter, setBlockFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("priority");

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createData, setCreateData] = useState({
    block_id: "B001",
    title: "",
    priority: "CRITICAL",
    due_date: "",
    assigned_to_user_id: "",
    source_issue: "",
  });

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [targetTask, setTargetTask] = useState(null);
  const [submitData, setSubmitData] = useState({
    findings: "",
    followup_notes: "",
    inspection_date: new Date().toISOString().split("T")[0],
  });

  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewData, setReviewData] = useState({
    decision: "APPROVE",
    comments: "",
  });

  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);

  // Show transient toast notification
  const showToast = (msg, type = "success") => {
    setActionFeedback({ msg, type });
    setTimeout(() => setActionFeedback(null), 3500);
  };

  // 1. Fetch Real Database Tasks from /api/tasks
  const fetchTasks = useCallback(async () => {
    if (!isAuthenticated) {
      setDbTasks([]);
      return;
    }
    setIsLoadingTasks(true);
    setTaskFetchError(null);
    try {
      const res = await fetch("/api/tasks", {
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        }
      });
      if (res.ok) {
        const data = await res.json();
        setDbTasks(data.tasks || []);
      } else {
        const err = await res.json().catch(() => ({}));
        setTaskFetchError(err.error || `Error ${res.status}: Failed to load tasks.`);
      }
    } catch (err) {
      setTaskFetchError("Network connection failure while loading operational tasks.");
    } finally {
      setIsLoadingTasks(false);
    }
  }, [isAuthenticated, authToken]);

  // 2. Fetch Users List for Assignment (Managers/Admins)
  useEffect(() => {
    if (canManageTasks) {
      fetch("/api/auth/users", {
        headers: { "Authorization": `Bearer ${authToken}` }
      })
        .then((r) => r.ok ? r.json() : { users: [] })
        .then((data) => setUsersList(data.users || []))
        .catch(() => setUsersList([]));
    }
  }, [canManageTasks, authToken]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  // 3. Extract Authoritative Recommended Directives from Datasets (42 blocks)
  const recommendedDirectives = useMemo(() => {
    const multiRiskList = datasets.multiRisk || [];
    const riskList = datasets.risk || [];
    const nutList = datasets.nutrients || [];
    const drisList = datasets.dris || [];

    const nutMap = new Map();
    nutList.forEach((n) => nutMap.set(String(n.Block_ID || "").trim().toUpperCase(), n));
    const drisMap = new Map();
    drisList.forEach((d) => drisMap.set(String(d.Block_ID || "").trim().toUpperCase(), d));
    const riskMap = new Map();
    riskList.forEach((r) => riskMap.set(String(r.Block_ID || "").trim().toUpperCase(), r));

    const baseList = multiRiskList.length > 0 ? multiRiskList : riskList;

    // Filter to blocks that have non-routine flags (HIGH risk, MEDIUM risk, or yield deficits)
    return baseList.map((r) => {
      const bid = String(r.Block_ID || "").trim().toUpperCase();
      const riskRow = riskMap.get(bid) || {};
      const nutRow = nutMap.get(bid) || {};
      const drisRow = drisMap.get(bid) || {};

      const riskLevel = String(r.Multi_Source_Risk_Level || r.Risk_Level || "LOW").toUpperCase();
      const riskScore = safeNum(r.Multi_Source_Risk_Score ?? r.Risk_Score, 0.0);
      const actualYield = safeNum(r.Actual_Productivity ?? riskRow.Actual_Yield_t_Ha);
      const expectedYield = safeNum(riskRow.Expected_Yield_t_Ha);
      const yieldGap = safeNum(r.Productivity_Deviation_pct ?? riskRow.Yield_Gap_pct);

      let priority = "ROUTINE";
      if (riskLevel === "HIGH") priority = "CRITICAL";
      else if (riskLevel === "MEDIUM") priority = "ELEVATED";

      const indicators = r.Main_Contributing_Indicators || r.Risk_Contributor || (
        yieldGap != null && yieldGap < -10 ? `Yield deficit (${fmt(yieldGap)}% vs cohort)` : "Nutrient ratio balance"
      );

      const isB005 = bid === "B005";
      const prescription = drisRow.Prescription_Recommendation || drisRow.Prescription || "";

      let recommendedAction = r.Recommended_Action;
      if (!recommendedAction) {
        if (riskLevel === "HIGH") {
          recommendedAction = `Convene joint agronomy audit for Block ${bid}. Review weed circle upkeep, check field drainage channels, and execute foliar balancing: ${prescription || "Prescribed foliar correction."}`;
        } else if (riskLevel === "MEDIUM") {
          recommendedAction = isB005
            ? `Follow up on mature stand yield gap. Verify leaf P and Mg fertilization without disrupting balanced DRIS equilibrium.`
            : `Verify field application logs for Block ${bid}. Follow fertilizer prescription: ${prescription || "Uniform fertilizer broadcast."}`;
        } else {
          recommendedAction = "Maintain standard circular weeding, weed circle upkeep, and scheduled standard fertilizer broadcast rounds.";
        }
      }

      const validationProtocol = riskLevel === "HIGH"
        ? "Target quarterly bunch census count and conduct Frond 17 foliar re-sampling at 60–90 days."
        : riskLevel === "MEDIUM"
          ? "Monitor monthly bunch delivery weights across the upcoming 3 harvest rounds."
          : "Routine annual foliar assay and standard monthly harvest weight tracking.";

      // Check if an operational database task is currently active for this block
      const hasActiveDbTask = dbTasks.some((t) => t.block_id === bid && t.status !== "COMPLETED");

      return {
        blockId: bid,
        riskLevel,
        riskScore,
        priority,
        actualYield,
        expectedYield,
        yieldGap,
        mainIndicators: indicators,
        recommendedAction,
        validationProtocol,
        hasActiveDbTask,
      };
    });
  }, [datasets.multiRisk, datasets.risk, datasets.nutrients, datasets.dris, dbTasks]);

  // 4. Categorize Real Tasks from Database Records
  const assignedTasks = useMemo(() => {
    return dbTasks.filter((t) => t.status === "ASSIGNED" || t.status === "OPEN");
  }, [dbTasks]);

  const inProgressTasks = useMemo(() => {
    return dbTasks.filter((t) => t.status === "IN_PROGRESS" || t.status === "SUBMITTED");
  }, [dbTasks]);

  const completedTasks = useMemo(() => {
    return dbTasks.filter((t) => t.status === "COMPLETED");
  }, [dbTasks]);

  // Accurate Task Counts strictly from database
  const counts = {
    recommended: recommendedDirectives.filter((d) => d.riskLevel !== "LOW").length,
    assigned: assignedTasks.length,
    inprogress: inProgressTasks.length,
    completed: completedTasks.length,
  };

  // 5. Filter & Sort Active Tab Items
  const currentTabItems = useMemo(() => {
    let items = [];
    if (activeTab === "recommended") {
      items = recommendedDirectives.filter((d) => {
        if (priorityFilter === "ALL") return true;
        return d.priority === priorityFilter;
      });
    } else if (activeTab === "assigned") {
      items = assignedTasks;
    } else if (activeTab === "inprogress") {
      items = inProgressTasks;
    } else if (activeTab === "completed") {
      items = completedTasks;
    }

    // Apply Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter((item) => {
        if (activeTab === "recommended") {
          return item.blockId.toLowerCase().includes(q) ||
                 item.mainIndicators.toLowerCase().includes(q) ||
                 item.recommendedAction.toLowerCase().includes(q);
        } else {
          return (item.title || "").toLowerCase().includes(q) ||
                 (item.block_id || "").toLowerCase().includes(q) ||
                 (item.task_id || "").toLowerCase().includes(q) ||
                 (item.assignee_name || "").toLowerCase().includes(q);
        }
      });
    }

    // Apply Block Filter
    if (blockFilter !== "ALL") {
      items = items.filter((item) => {
        const bid = activeTab === "recommended" ? item.blockId : item.block_id;
        return bid === blockFilter;
      });
    }

    // Apply Priority Filter for DB Tasks
    if (activeTab !== "recommended" && priorityFilter !== "ALL") {
      items = items.filter((item) => item.priority === priorityFilter);
    }

    // Sort Items
    return [...items].sort((a, b) => {
      const bidA = activeTab === "recommended" ? a.blockId : a.block_id;
      const bidB = activeTab === "recommended" ? b.blockId : b.block_id;
      if (sortBy === "block") {
        return naturalSortKey(bidA) - naturalSortKey(bidB);
      }
      if (sortBy === "due_date" && activeTab !== "recommended") {
        return (a.due_date || "9999").localeCompare(b.due_date || "9999");
      }
      if (sortBy === "recent" && activeTab !== "recommended") {
        return (b.created_at || "").localeCompare(a.created_at || "");
      }
      // Default: priority
      const pMap = { CRITICAL: 1, ELEVATED: 2, ROUTINE: 3 };
      const diff = (pMap[a.priority] || 4) - (pMap[b.priority] || 4);
      if (diff !== 0) return diff;
      return naturalSortKey(bidA) - naturalSortKey(bidB);
    });
  }, [activeTab, recommendedDirectives, assignedTasks, inProgressTasks, completedTasks, searchQuery, blockFilter, priorityFilter, sortBy]);

  // 6. Action Handlers

  // Create Task (Admin / Manager)
  const handleOpenCreateModal = (prefill = null) => {
    if (!canManageTasks) {
      if (!isAuthenticated && onOpenLogin) onOpenLogin();
      return;
    }
    const defaultBlock = prefill?.blockId || "B001";
    setCreateData({
      block_id: defaultBlock,
      title: prefill ? `Block ${defaultBlock} ${prefill.mainIndicators || 'Agronomy Inspection'}` : `Field Inspection for Block ${defaultBlock}`,
      priority: prefill?.priority || "ROUTINE",
      due_date: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
      assigned_to_user_id: "",
      source_issue: prefill?.recommendedAction || "Routine foliar and bunch development field inspection.",
    });
    setShowCreateModal(true);
  };

  const handleCreateTaskSubmit = async (e) => {
    e.preventDefault();
    if (!canManageTasks) return;
    setIsSubmittingAction(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          block_id: createData.block_id,
          title: createData.title,
          priority: createData.priority,
          due_date: createData.due_date || null,
          assigned_to_user_id: createData.assigned_to_user_id || null,
          source_issue: createData.source_issue,
          checklist: [
            "Inspect Frond 17 leaf color and rachis development",
            "Verify weed circle radius and circular maintenance",
            "Inspect bunch count and check for rat or insect damage",
            "Check field water drainage and surface moisture status"
          ]
        })
      });
      if (res.ok) {
        setShowCreateModal(false);
        showToast(`Task for Block ${createData.block_id} created successfully.`);
        fetchTasks();
        setActiveTab("assigned");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Failed to create field task.", "error");
      }
    } catch {
      showToast("Network error creating task.", "error");
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Worker: Start Inspection (PATCH status -> IN_PROGRESS)
  const handleStartInspection = async (task) => {
    if (!isAuthenticated) return;
    setIsSubmittingAction(true);
    try {
      const res = await fetch(`/api/tasks/${task.task_id}`, {
        method: "PATCH",
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ status: "IN_PROGRESS" })
      });
      if (res.ok) {
        showToast(`Task ${task.task_id} is now IN PROGRESS.`);
        fetchTasks();
        setActiveTab("inprogress");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Failed to update status.", "error");
      }
    } catch {
      showToast("Network error updating task status.", "error");
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Worker: Submit Findings
  const handleOpenSubmitModal = (task) => {
    setTargetTask(task);
    setSubmitData({
      findings: task.worker_findings || "",
      followup_notes: task.worker_followup_notes || "",
      inspection_date: task.worker_inspection_date || new Date().toISOString().split("T")[0],
    });
    setShowSubmitModal(true);
  };

  const handleSubmitFindings = async (e) => {
    e.preventDefault();
    if (!targetTask) return;
    setIsSubmittingAction(true);
    try {
      const res = await fetch(`/api/tasks/${targetTask.task_id}/submit`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(submitData)
      });
      if (res.ok) {
        setShowSubmitModal(false);
        showToast(`Inspection submitted for ${targetTask.task_id}. Awaiting Manager Review.`);
        fetchTasks();
        setActiveTab("inprogress");
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Failed to submit findings.", "error");
      }
    } catch {
      showToast("Network error submitting inspection findings.", "error");
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Manager/Admin: Review Task (APPROVE -> COMPLETED or RETURN)
  const handleOpenReviewModal = (task) => {
    if (task.assigned_to_user_id === currentUser?.id) {
      showToast("Self-Review Restricted: You cannot review a task assigned to yourself.", "error");
      return;
    }
    setTargetTask(task);
    setReviewData({
      decision: "APPROVE",
      comments: "Field observations verified against standard agronomic protocols.",
    });
    setShowReviewModal(true);
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!targetTask) return;
    setIsSubmittingAction(true);
    try {
      const res = await fetch(`/api/tasks/${targetTask.task_id}/review`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${authToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(reviewData)
      });
      if (res.ok) {
        setShowReviewModal(false);
        const actionWord = reviewData.decision === "APPROVE" ? "completed" : "returned";
        showToast(`Task ${targetTask.task_id} successfully ${actionWord}.`);
        fetchTasks();
        if (reviewData.decision === "APPROVE") {
          setActiveTab("completed");
        }
      } else {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || "Failed to submit review.", "error");
      }
    } catch {
      showToast("Network error submitting manager review.", "error");
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // Blocks list for dropdown
  const blockOptions = useMemo(() => {
    return Array.from({ length: 42 }, (_, i) => `B${String(i + 1).padStart(3, "0")}`);
  }, []);

  return (
    <div className="field-action-container">
      {/* Toast Notification */}
      {actionFeedback && (
        <div className={`fac-toast ${actionFeedback.type}`}>
          {actionFeedback.type === "error" ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{actionFeedback.msg}</span>
        </div>
      )}

      {/* 1. HERO & ROLE CONTEXT BANNER */}
      <section className="fac-hero-banner">
        <div className="fac-hero-content">
          <div className="fac-eyebrow">
            <ClipboardCheck size={16} className="text-emerald" />
            <span>OPERATIONAL FIELD OPERATIONS HUB</span>
          </div>
          <h1 className="fac-title">Field Action Center</h1>
          <p className="fac-subtitle">
            Bridge agronomic intelligence with real-world execution. Convert multi-source directives into dispatched work orders, track inspections, and complete managerial verification with an immutable audit log.
          </p>

          <div className="fac-role-context-strip">
            <div className="fac-role-info">
              <span className={`fac-role-pill role-${userRole.toLowerCase()}`}>
                <Shield size={12} />
                {userRole}
              </span>
              <span className="fac-user-tag">
                {isAuthenticated
                  ? (currentUser?.full_name || currentUser?.email)
                  : "Public Viewer (Read-Only Mode)"}
              </span>
            </div>
            <div className="fac-hero-actions">
              {canManageTasks && (
                <button
                  type="button"
                  className="fac-create-task-btn"
                  onClick={() => handleOpenCreateModal()}
                >
                  <Plus size={15} />
                  <span>Create Field Task</span>
                </button>
              )}
              {!isAuthenticated && (
                <button
                  type="button"
                  className="fac-signin-cta-btn"
                  onClick={onOpenLogin}
                >
                  <Lock size={14} />
                  <span>Sign In for Operational Access</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. FOUR SEPARATED WORKFLOW TABS */}
      <div className="fac-tabs-nav-bar">
        <div className="fac-tabs-strip">
          <button
            type="button"
            className={`fac-tab-btn ${activeTab === "recommended" ? "active" : ""}`}
            onClick={() => setActiveTab("recommended")}
          >
            <Sparkles size={16} className="tab-icon text-emerald" />
            <span className="tab-label">Recommended Directives</span>
            <span className="fac-tab-counter">{counts.recommended}</span>
          </button>

          <button
            type="button"
            className={`fac-tab-btn ${activeTab === "assigned" ? "active" : ""}`}
            onClick={() => setActiveTab("assigned")}
          >
            <ClipboardCheck size={16} className="tab-icon text-amber" />
            <span className="tab-label">Assigned Tasks</span>
            <span className={`fac-tab-counter ${counts.assigned > 0 ? "has-count" : ""}`}>
              {counts.assigned}
            </span>
          </button>

          <button
            type="button"
            className={`fac-tab-btn ${activeTab === "inprogress" ? "active" : ""}`}
            onClick={() => setActiveTab("inprogress")}
          >
            <Clock3 size={16} className="tab-icon text-blue-400" />
            <span className="tab-label">In Progress Tasks</span>
            <span className={`fac-tab-counter ${counts.inprogress > 0 ? "has-count" : ""}`}>
              {counts.inprogress}
            </span>
          </button>

          <button
            type="button"
            className={`fac-tab-btn ${activeTab === "completed" ? "active" : ""}`}
            onClick={() => setActiveTab("completed")}
          >
            <CheckCircle2 size={16} className="tab-icon text-emerald" />
            <span className="tab-label">Completed Tasks</span>
            <span className="fac-tab-counter">{counts.completed}</span>
          </button>
        </div>

        <button
          type="button"
          className="fac-refresh-btn"
          onClick={fetchTasks}
          title="Refresh tasks from database"
          disabled={isLoadingTasks}
        >
          <RefreshCw size={14} className={isLoadingTasks ? "animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 3. SEARCH & FILTER TOOLBAR */}
      <div className="fac-filter-bar">
        <div className="fac-search-box">
          <Search size={15} className="text-dim" />
          <input
            type="text"
            className="fac-search-input"
            placeholder={activeTab === "recommended" ? "Search block ID or issue…" : "Search task title, block ID, assignee…"}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" className="clear-search-btn" onClick={() => setSearchQuery("")}>
              <X size={13} />
            </button>
          )}
        </div>

        <div className="fac-filter-controls">
          <div className="filter-select-wrap">
            <label htmlFor="filter-priority" className="filter-label">Priority:</label>
            <select
              id="filter-priority"
              className="fac-select"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="ALL">All Priorities</option>
              <option value="CRITICAL">Critical</option>
              <option value="ELEVATED">Elevated</option>
              <option value="ROUTINE">Routine</option>
            </select>
          </div>

          <div className="filter-select-wrap">
            <label htmlFor="filter-block" className="filter-label">Block:</label>
            <select
              id="filter-block"
              className="fac-select"
              value={blockFilter}
              onChange={(e) => setBlockFilter(e.target.value)}
            >
              <option value="ALL">All 42 Blocks</option>
              {blockOptions.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

          <div className="filter-select-wrap">
            <label htmlFor="filter-sort" className="filter-label">Sort:</label>
            <select
              id="filter-sort"
              className="fac-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="priority">Priority First</option>
              <option value="block">Block Number (Natural)</option>
              {activeTab !== "recommended" && <option value="due_date">Due Date</option>}
              {activeTab !== "recommended" && <option value="recent">Most Recent</option>}
            </select>
          </div>
        </div>
      </div>

      {/* 4. CONTENT SECTIONS */}

      {/* TAB 1: RECOMMENDED ACTIONS */}
      {activeTab === "recommended" && (
        <div className="fac-tab-content">
          <div className="fac-tab-intro">
            <div>
              <h3>AI &amp; Canonical Agronomic Directives</h3>
              <p>Authoritative field recommendations derived from verified harvest trajectories, Frond 17 foliar assays, and DRIS diagnostic ratios.</p>
            </div>
            {canManageTasks && (
              <span className="fac-hint-tag">Managers can convert any directive into a dispatched field task</span>
            )}
          </div>

          {currentTabItems.length === 0 ? (
            <div className="fac-empty-state">
              <Sparkles size={36} className="text-dim" />
              <h4>No Directives Match Filter</h4>
              <p>No agronomic directives match the selected priority or search filter.</p>
            </div>
          ) : (
            <div className="fac-grid">
              {currentTabItems.map((item) => (
                <div key={item.blockId} className={`fac-card priority-${item.priority.toLowerCase()}`}>
                  <div className="fac-card-header">
                    <div className="fac-card-title-group">
                      <span className="fac-block-badge">Block {item.blockId}</span>
                      <span className={`fac-risk-tier-badge tier-${item.riskLevel.toLowerCase()}`}>
                        {item.riskLevel} RISK ({fmt(item.riskScore, 1)})
                      </span>
                    </div>
                    <span className={`fac-priority-pill priority-${item.priority.toLowerCase()}`}>
                      {item.priority} PRIORITY
                    </span>
                  </div>

                  <div className="fac-card-body">
                    <div className="fac-indicators-row">
                      <span className="fac-meta-label">Primary Constraint:</span>
                      <strong className="fac-meta-val">{item.mainIndicators}</strong>
                    </div>

                    <div className="fac-directive-box">
                      <span className="fac-meta-label">Recommended Action:</span>
                      <p className="fac-directive-text">{item.recommendedAction}</p>
                    </div>

                    <div className="fac-validation-box">
                      <span className="fac-meta-label">Follow-Up Protocol:</span>
                      <p className="fac-validation-text">{item.validationProtocol}</p>
                    </div>

                    {item.hasActiveDbTask && (
                      <div className="fac-active-task-banner">
                        <CheckSquare size={13} className="text-emerald" />
                        <span>Active Field Task Dispatched in Database</span>
                      </div>
                    )}
                  </div>

                  <div className="fac-card-footer">
                    {canManageTasks && (
                      <button
                        type="button"
                        className="fac-action-btn primary"
                        onClick={() => handleOpenCreateModal(item)}
                      >
                        <Plus size={14} />
                        <span>Dispatch Field Task</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="fac-action-btn outline"
                      onClick={() => onNavigateBlock && onNavigateBlock(item.blockId)}
                    >
                      <span>Inspect Intelligence</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ASSIGNED TASKS */}
      {activeTab === "assigned" && (
        <div className="fac-tab-content">
          <div className="fac-tab-intro">
            <div>
              <h3>Assigned Field Inspection Tasks</h3>
              <p>Operational work orders dispatched to field inspectors awaiting field execution.</p>
            </div>
            {isWorker && (
              <span className="fac-hint-tag">Click "Start Inspection" to transition task to In Progress</span>
            )}
          </div>

          {!isAuthenticated ? (
            <div className="fac-empty-state auth-required">
              <Lock size={36} className="text-amber" />
              <h4>Authentication Required</h4>
              <p>Sign in with your enterprise credentials to view assigned operational field tasks.</p>
              <button type="button" className="fac-cta-button" onClick={onOpenLogin}>
                Sign In to View Tasks
              </button>
            </div>
          ) : currentTabItems.length === 0 ? (
            <div className="fac-empty-state">
              <ClipboardCheck size={36} className="text-dim" />
              <h4>No Assigned Tasks</h4>
              <p>There are no field tasks currently in Assigned status.</p>
              {canManageTasks && (
                <button type="button" className="fac-cta-button" onClick={() => handleOpenCreateModal()}>
                  <Plus size={14} />
                  <span>Create New Task</span>
                </button>
              )}
            </div>
          ) : (
            <div className="fac-grid">
              {currentTabItems.map((task) => (
                <div key={task.task_id} className={`fac-card priority-${task.priority.toLowerCase()}`}>
                  <div className="fac-card-header">
                    <div className="fac-card-title-group">
                      <span className="fac-task-id">{task.task_id}</span>
                      <span className="fac-block-badge">Block {task.block_id}</span>
                    </div>
                    <span className={`fac-priority-pill priority-${task.priority.toLowerCase()}`}>
                      {task.priority}
                    </span>
                  </div>

                  <h4 className="fac-task-title">{task.title}</h4>

                  <div className="fac-card-meta-grid">
                    <div className="meta-item">
                      <User size={13} className="text-dim" />
                      <span>Assignee:</span>
                      <strong>{task.assignee_name || "Unassigned"}</strong>
                    </div>
                    <div className="meta-item">
                      <Calendar size={13} className="text-dim" />
                      <span>Due Date:</span>
                      <strong>{task.due_date || "No deadline"}</strong>
                    </div>
                  </div>

                  <div className="fac-card-body">
                    {task.source_issue && (
                      <p className="fac-task-desc">{task.source_issue}</p>
                    )}

                    {task.checklist && task.checklist.length > 0 && (
                      <div className="fac-checklist-preview">
                        <span className="checklist-heading">Field Inspection Checklist:</span>
                        <ul>
                          {task.checklist.slice(0, 3).map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  <div className="fac-card-footer">
                    {/* Worker Actions */}
                    {isWorker && task.assigned_to_user_id === currentUser?.id && (
                      <>
                        <button
                          type="button"
                          className="fac-action-btn primary"
                          onClick={() => handleStartInspection(task)}
                          disabled={isSubmittingAction}
                        >
                          <Clock3 size={14} />
                          <span>Start Inspection</span>
                        </button>
                        <button
                          type="button"
                          className="fac-action-btn success"
                          onClick={() => handleOpenSubmitModal(task)}
                        >
                          <FileText size={14} />
                          <span>Submit Findings</span>
                        </button>
                      </>
                    )}

                    {/* Manager / Admin Actions */}
                    {canManageTasks && (
                      <button
                        type="button"
                        className="fac-action-btn outline"
                        onClick={() => handleStartInspection(task)}
                        title="Mark task as In Progress"
                      >
                        <Clock3 size={14} />
                        <span>Move to In Progress</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="fac-action-btn link"
                      onClick={() => onNavigateBlock && onNavigateBlock(task.block_id, task.task_id)}
                    >
                      <span>Block Detail</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: IN PROGRESS TASKS */}
      {activeTab === "inprogress" && (
        <div className="fac-tab-content">
          <div className="fac-tab-intro">
            <div>
              <h3>In Progress &amp; Submitted Inspections</h3>
              <p>Active field evaluations underway or submitted by workers awaiting manager verification.</p>
            </div>
          </div>

          {!isAuthenticated ? (
            <div className="fac-empty-state auth-required">
              <Lock size={36} className="text-amber" />
              <h4>Authentication Required</h4>
              <p>Sign in with your enterprise credentials to monitor in-progress inspections.</p>
              <button type="button" className="fac-cta-button" onClick={onOpenLogin}>
                Sign In to View Tasks
              </button>
            </div>
          ) : currentTabItems.length === 0 ? (
            <div className="fac-empty-state">
              <Clock3 size={36} className="text-dim" />
              <h4>No Active In-Progress Tasks</h4>
              <p>There are no field tasks currently underway or submitted for review.</p>
            </div>
          ) : (
            <div className="fac-grid">
              {currentTabItems.map((task) => {
                const isSubmitted = task.status === "SUBMITTED";
                const isSelfAssigned = task.assigned_to_user_id === currentUser?.id;

                return (
                  <div key={task.task_id} className={`fac-card priority-${task.priority.toLowerCase()} ${isSubmitted ? "status-submitted" : ""}`}>
                    <div className="fac-card-header">
                      <div className="fac-card-title-group">
                        <span className="fac-task-id">{task.task_id}</span>
                        <span className="fac-block-badge">Block {task.block_id}</span>
                      </div>
                      <div className="fac-header-badges">
                        <span className={`fac-status-badge status-${task.status.toLowerCase()}`}>
                          {isSubmitted ? "SUBMITTED FOR REVIEW" : "IN PROGRESS"}
                        </span>
                        <span className={`fac-priority-pill priority-${task.priority.toLowerCase()}`}>
                          {task.priority}
                        </span>
                      </div>
                    </div>

                    <h4 className="fac-task-title">{task.title}</h4>

                    <div className="fac-card-meta-grid">
                      <div className="meta-item">
                        <User size={13} className="text-dim" />
                        <span>Inspector:</span>
                        <strong>{task.assignee_name || "Assigned Worker"}</strong>
                      </div>
                      <div className="meta-item">
                        <Calendar size={13} className="text-dim" />
                        <span>Due Date:</span>
                        <strong>{task.due_date || "Standard"}</strong>
                      </div>
                    </div>

                    <div className="fac-card-body">
                      {isSubmitted ? (
                        <div className="fac-submitted-observations-box">
                          <span className="observations-tag">Worker Field Findings:</span>
                          <p className="findings-text">{task.worker_findings || "No findings recorded."}</p>
                          {task.worker_followup_notes && (
                            <p className="notes-text">
                              <strong>Notes:</strong> {task.worker_followup_notes}
                            </p>
                          )}
                          <span className="inspection-date-stamp">
                            Inspected on {task.worker_inspection_date || "Recent"}
                          </span>
                        </div>
                      ) : (
                        <p className="fac-task-desc">
                          Field inspector is actively surveying ground conditions, weed circles, and canopy vitality.
                        </p>
                      )}
                    </div>

                    <div className="fac-card-footer">
                      {/* Worker Action: Submit Observations */}
                      {isWorker && !isSubmitted && isSelfAssigned && (
                        <button
                          type="button"
                          className="fac-action-btn primary"
                          onClick={() => handleOpenSubmitModal(task)}
                        >
                          <FileText size={14} />
                          <span>Submit Inspection Findings</span>
                        </button>
                      )}

                      {/* Manager Action: Review Submission */}
                      {canManageTasks && isSubmitted && (
                        isSelfAssigned ? (
                          <div className="self-review-blocked-pill" title="Managers cannot review their own assignments">
                            <ShieldAlert size={14} className="text-amber" />
                            <span>Self-Review Restricted</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="fac-action-btn review"
                            onClick={() => handleOpenReviewModal(task)}
                          >
                            <CheckSquare size={14} />
                            <span>Review &amp; Approve Task</span>
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        className="fac-action-btn link"
                        onClick={() => onNavigateBlock && onNavigateBlock(task.block_id, task.task_id)}
                      >
                        <span>Block Detail</span>
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMPLETED TASKS */}
      {activeTab === "completed" && (
        <div className="fac-tab-content">
          <div className="fac-tab-intro">
            <div>
              <h3>Completed Field Inspections &amp; Verifications</h3>
              <p>Audited and verified operational records archived with manager confirmation.</p>
            </div>
          </div>

          {!isAuthenticated ? (
            <div className="fac-empty-state auth-required">
              <Lock size={36} className="text-amber" />
              <h4>Authentication Required</h4>
              <p>Sign in with your enterprise credentials to view completed task audit logs.</p>
              <button type="button" className="fac-cta-button" onClick={onOpenLogin}>
                Sign In to View Tasks
              </button>
            </div>
          ) : currentTabItems.length === 0 ? (
            <div className="fac-empty-state">
              <CheckCircle2 size={36} className="text-dim" />
              <h4>No Completed Tasks Yet</h4>
              <p>There are no tasks archived as completed in the operational database.</p>
            </div>
          ) : (
            <div className="fac-grid">
              {currentTabItems.map((task) => (
                <div key={task.task_id} className="fac-card completed">
                  <div className="fac-card-header">
                    <div className="fac-card-title-group">
                      <span className="fac-task-id">{task.task_id}</span>
                      <span className="fac-block-badge">Block {task.block_id}</span>
                    </div>
                    <span className="fac-status-badge status-completed">
                      <CheckCircle2 size={13} className="text-emerald" />
                      COMPLETED
                    </span>
                  </div>

                  <h4 className="fac-task-title">{task.title}</h4>

                  <div className="fac-card-meta-grid">
                    <div className="meta-item">
                      <User size={13} className="text-dim" />
                      <span>Inspector:</span>
                      <strong>{task.assignee_name || "Field Agronomist"}</strong>
                    </div>
                    <div className="meta-item">
                      <UserCheck size={13} className="text-dim" />
                      <span>Reviewer:</span>
                      <strong>{task.reviewer_name || "Manager"}</strong>
                    </div>
                  </div>

                  <div className="fac-card-body">
                    {task.worker_findings && (
                      <div className="fac-submitted-observations-box">
                        <span className="observations-tag">Inspection Findings:</span>
                        <p className="findings-text">{task.worker_findings}</p>
                      </div>
                    )}

                    {task.manager_review_comments && (
                      <div className="fac-manager-comment-box">
                        <span className="comments-tag">Manager Review Note:</span>
                        <p className="comment-text">"{task.manager_review_comments}"</p>
                      </div>
                    )}
                  </div>

                  <div className="fac-card-footer">
                    <span className="completion-date-stamp">
                      Completed: {task.completed_at ? new Date(task.completed_at).toLocaleDateString() : "Verified"}
                    </span>
                    <button
                      type="button"
                      className="fac-action-btn link"
                      onClick={() => onNavigateBlock && onNavigateBlock(task.block_id, task.task_id)}
                    >
                      <span>Block Detail</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 1: CREATE FIELD TASK (MANAGERS & ADMINS)                   */}
      {/* ================================================================ */}
      {showCreateModal && (
        <div className="fac-modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="fac-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fac-modal-header">
              <div className="modal-title-row">
                <Plus size={18} className="text-emerald" />
                <h3>Create Field Inspection Task</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowCreateModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateTaskSubmit} className="fac-modal-form">
              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="create-block-select" className="form-label">Operational Block *</label>
                  <select
                    id="create-block-select"
                    className="form-select"
                    value={createData.block_id}
                    onChange={(e) => setCreateData({ ...createData, block_id: e.target.value })}
                    required
                  >
                    {blockOptions.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="create-priority-select" className="form-label">Task Priority *</label>
                  <select
                    id="create-priority-select"
                    className="form-select"
                    value={createData.priority}
                    onChange={(e) => setCreateData({ ...createData, priority: e.target.value })}
                  >
                    <option value="CRITICAL">Critical (Immediate Audit)</option>
                    <option value="ELEVATED">Elevated (14-Day Review)</option>
                    <option value="ROUTINE">Routine (Standard Schedule)</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="create-title-input" className="form-label">Task Title *</label>
                <input
                  id="create-title-input"
                  type="text"
                  className="form-input"
                  value={createData.title}
                  onChange={(e) => setCreateData({ ...createData, title: e.target.value })}
                  placeholder="e.g. Block B001 Frond 17 Foliar Verification"
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="create-assignee-select" className="form-label">Assign Worker / Inspector</label>
                  <select
                    id="create-assignee-select"
                    className="form-select"
                    value={createData.assigned_to_user_id}
                    onChange={(e) => setCreateData({ ...createData, assigned_to_user_id: e.target.value })}
                  >
                    <option value="">Unassigned (Queue for Claim)</option>
                    {usersList
                      .filter((u) => u.role === "WORKER" || u.role === "MANAGER")
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} ({u.role}) — {u.email}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="create-due-date" className="form-label">Due Date</label>
                  <input
                    id="create-due-date"
                    type="date"
                    className="form-input"
                    value={createData.due_date}
                    onChange={(e) => setCreateData({ ...createData, due_date: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="create-issue-desc" className="form-label">Source Issue &amp; Instructions</label>
                <textarea
                  id="create-issue-desc"
                  className="form-textarea"
                  rows={3}
                  value={createData.source_issue}
                  onChange={(e) => setCreateData({ ...createData, source_issue: e.target.value })}
                  placeholder="Describe specific symptoms, leaf nutrient deficits, or drainage channels to inspect…"
                />
              </div>

              <div className="fac-modal-actions">
                <button
                  type="button"
                  className="fac-btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fac-btn-primary"
                  disabled={isSubmittingAction}
                >
                  {isSubmittingAction ? "Creating Task…" : "Create & Dispatch Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 2: SUBMIT INSPECTION FINDINGS (WORKERS)                    */}
      {/* ================================================================ */}
      {showSubmitModal && targetTask && (
        <div className="fac-modal-backdrop" onClick={() => setShowSubmitModal(false)}>
          <div className="fac-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fac-modal-header">
              <div className="modal-title-row">
                <FileText size={18} className="text-emerald" />
                <h3>Submit Field Findings for {targetTask.task_id}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowSubmitModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitFindings} className="fac-modal-form">
              <div className="fac-modal-task-context">
                <strong>Block {targetTask.block_id}:</strong> {targetTask.title}
              </div>

              <div className="form-group">
                <label htmlFor="submit-inspection-date" className="form-label">Inspection Date *</label>
                <input
                  id="submit-inspection-date"
                  type="date"
                  className="form-input"
                  value={submitData.inspection_date}
                  onChange={(e) => setSubmitData({ ...submitData, inspection_date: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="submit-findings" className="form-label">Ground Findings &amp; Observations *</label>
                <textarea
                  id="submit-findings"
                  className="form-textarea"
                  rows={4}
                  value={submitData.findings}
                  onChange={(e) => setSubmitData({ ...submitData, findings: e.target.value })}
                  placeholder="Document weed circle radius, frond chlorosis, bunch development, or drainage clearance…"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="submit-followup" className="form-label">Follow-Up Action Notes</label>
                <textarea
                  id="submit-followup"
                  className="form-textarea"
                  rows={2}
                  value={submitData.followup_notes}
                  onChange={(e) => setSubmitData({ ...submitData, followup_notes: e.target.value })}
                  placeholder="Recommended corrective round, re-sampling timeframe, or agronomist advice…"
                />
              </div>

              <div className="fac-modal-actions">
                <button
                  type="button"
                  className="fac-btn-secondary"
                  onClick={() => setShowSubmitModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fac-btn-primary"
                  disabled={isSubmittingAction}
                >
                  {isSubmittingAction ? "Submitting…" : "Submit for Manager Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 3: REVIEW & APPROVE TASK (MANAGERS & ADMINS)               */}
      {/* ================================================================ */}
      {showReviewModal && targetTask && (
        <div className="fac-modal-backdrop" onClick={() => setShowReviewModal(false)}>
          <div className="fac-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="fac-modal-header">
              <div className="modal-title-row">
                <CheckSquare size={18} className="text-emerald" />
                <h3>Manager Review: {targetTask.task_id}</h3>
              </div>
              <button type="button" className="modal-close-btn" onClick={() => setShowReviewModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="fac-modal-form">
              <div className="fac-modal-task-context">
                <strong>Block {targetTask.block_id}:</strong> {targetTask.title}
                <div style={{ marginTop: "6px", fontSize: "11px", color: "#94a3b8" }}>
                  Submitted by <strong>{targetTask.assignee_name || "Field Inspector"}</strong> on {targetTask.worker_inspection_date || "Recent"}
                </div>
              </div>

              <div className="fac-review-findings-card">
                <span className="findings-label">Worker Reported Findings:</span>
                <p className="findings-body">{targetTask.worker_findings || "No findings recorded."}</p>
                {targetTask.worker_followup_notes && (
                  <p className="notes-body"><strong>Worker Notes:</strong> {targetTask.worker_followup_notes}</p>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Review Decision *</label>
                <div className="fac-decision-group">
                  <label className={`decision-btn ${reviewData.decision === "APPROVE" ? "active" : ""}`}>
                    <input
                      type="radio"
                      name="decision"
                      value="APPROVE"
                      checked={reviewData.decision === "APPROVE"}
                      onChange={() => setReviewData({ ...reviewData, decision: "APPROVE" })}
                    />
                    <CheckCircle2 size={16} className="text-emerald" />
                    <span>Approve &amp; Mark Completed</span>
                  </label>
                  <label className={`decision-btn return ${reviewData.decision === "RETURN" ? "active" : ""}`}>
                    <input
                      type="radio"
                      name="decision"
                      value="RETURN"
                      checked={reviewData.decision === "RETURN"}
                      onChange={() => setReviewData({ ...reviewData, decision: "RETURN" })}
                    />
                    <RotateCcw size={16} className="text-amber" />
                    <span>Return for Re-Inspection</span>
                  </label>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="review-comments" className="form-label">Manager Review Comments *</label>
                <textarea
                  id="review-comments"
                  className="form-textarea"
                  rows={3}
                  value={reviewData.comments}
                  onChange={(e) => setReviewData({ ...reviewData, comments: e.target.value })}
                  placeholder="Record management verification notes, fertilizer round confirmation, or rejection reason…"
                  required
                />
              </div>

              <div className="fac-modal-actions">
                <button
                  type="button"
                  className="fac-btn-secondary"
                  onClick={() => setShowReviewModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fac-btn-primary"
                  disabled={isSubmittingAction}
                >
                  {isSubmittingAction ? "Submitting Review…" : "Confirm Review Decision"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
