import { useEffect, useMemo, useState } from "react";
import "./App.css";
import { AuthPage } from "./components/AuthPage";
import { BriefEditor } from "./components/BriefEditor";
import { Header } from "./components/Header";
import {
  FileTextIcon,
  HelpCircleIcon,
  MessageSquareIcon,
  SplitColumnsIcon,
} from "./components/Icons";
import { InputPanel } from "./components/InputPanel";
import { QuestionsPanel } from "./components/QuestionsPanel";
import { ReplyLoopDrawer } from "./components/ReplyLoopDrawer";
import { SplitScreenReview } from "./components/SplitScreenReview";
import {
  SAMPLE_ANALYZE_REQUEST,
  SAMPLE_ANALYZE_RESPONSE,
  SAMPLE_REPLY_TEXT,
  SAMPLE_REPLY_UPDATE_RESPONSE,
  cloneSample,
} from "./data/mockSamples";
import {
  ApiClientError,
  analyzeRequest,
  checkHealth,
  submitReplyUpdate,
} from "./services/apiClient";
import { signOutUser, subscribeToAuth } from "./services/firebase";
import { MAX_INPUT_CHARS } from "./utils/formatters";
import { computeReadinessSummary } from "./utils/readiness";
import { buildCurrentBriefPayload } from "./utils/schemaSanitizer";
import {
  clearWorkspaceState,
  loadTheme,
  loadWorkspaceState,
  saveTheme,
  saveWorkspaceState,
} from "./utils/storage";

function getNextNumericId(list, prefix) {
  const regex = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const entry of list) {
    const match = typeof entry?.id === "string" ? regex.exec(entry.id) : null;
    if (match) {
      const n = Number(match[1]);
      if (n > max) max = n;
    }
  }
  return `${prefix}${max + 1}`;
}

export default function App() {
  const initialSaved = useMemo(() => loadWorkspaceState(), []);

  const [theme, setTheme] = useState(() => loadTheme());
  const [route, setRoute] = useState(() =>
    typeof window !== "undefined" ? window.location.pathname : "/"
  );
  const [authUser, setAuthUser] = useState(null);
  const [healthStatus, setHealthStatus] = useState("checking");
  const [demoMode, setDemoMode] = useState(() => Boolean(initialSaved?.isDemo));

  const [inputText, setInputText] = useState(
    () => initialSaved?.originalText || ""
  );
  const [originalText, setOriginalText] = useState(
    () => initialSaved?.originalText || ""
  );
  const [items, setItems] = useState(() => initialSaved?.items || []);
  const [contradictions, setContradictions] = useState(
    () => initialSaved?.contradictions || []
  );
  const [questions, setQuestions] = useState(
    () => initialSaved?.questions || []
  );
  const [replySourcedItemIds, setReplySourcedItemIds] = useState(
    () => initialSaved?.replySourcedItemIds || []
  );
  const [checklistChecked, setChecklistChecked] = useState(
    () => initialSaved?.checklistChecked || {}
  );
  const [changeLog, setChangeLog] = useState(
    () => initialSaved?.changeLog || []
  );

  const [replyText, setReplyText] = useState(
    () => initialSaved?.replyText || ""
  );
  const [proposedDiffs, setProposedDiffs] = useState(
    () => initialSaved?.proposedDiffs || []
  );
  const [newContradictions, setNewContradictions] = useState(
    () => initialSaved?.newContradictions || []
  );
  const [readinessIfAllAccepted, setReadinessIfAllAccepted] = useState(
    () => initialSaved?.readinessIfAllAccepted || null
  );

  const [activeTab, setActiveTab] = useState(() =>
    initialSaved?.items?.length ? "review" : "input"
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [editorTarget, setEditorTarget] = useState({ id: null, nonce: 0 });

  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState(null);
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyError, setReplyError] = useState(null);
  const [replyAnalyzed, setReplyAnalyzed] = useState(false);
  const [isDemoBrief, setIsDemoBrief] = useState(() =>
    Boolean(initialSaved?.isDemo)
  );

  const hasBrief = items.length > 0 && originalText.length > 0;

  const readiness = useMemo(
    () => computeReadinessSummary(items, contradictions, questions),
    [items, contradictions, questions]
  );

  const pendingDiffCount = useMemo(
    () => proposedDiffs.filter((d) => d.user_decision === "pending").length,
    [proposedDiffs]
  );

  // Sync theme attribute to <html>
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    saveTheme(theme);
  }, [theme]);

  // Listen to Firebase Auth state (no-op returning null if unconfigured)
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setAuthUser(user);
    });
    return () => unsubscribe();
  }, []);

  // Keep lightweight client-side routing (/ , /login , /register) in sync
  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = (path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoute(path);
  };

  const handleAuthSuccess = (user) => {
    setAuthUser(user);
    navigate("/");
  };

  const handleSignOut = async () => {
    await signOutUser();
    setAuthUser(null);
  };

  const checkBackendHealth = () => {
    setHealthStatus("checking");
    return checkHealth()
      .then((res) => {
        if (res?.status === "ok" && res?.model_configured) {
          setHealthStatus("ok");
        } else if (res?.status === "ok") {
          setHealthStatus("no_model");
        } else {
          setHealthStatus("offline");
        }
      })
      .catch(() => {
        setHealthStatus("offline");
      });
  };

  // Check backend health once on mount
  useEffect(() => {
    let active = true;
    checkHealth()
      .then((res) => {
        if (!active) return;
        if (res?.status === "ok" && res?.model_configured) {
          setHealthStatus("ok");
        } else if (res?.status === "ok") {
          setHealthStatus("no_model");
        } else {
          setHealthStatus("offline");
        }
      })
      .catch(() => {
        if (!active) return;
        setHealthStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace to localStorage whenever brief state changes
  useEffect(() => {
    if (!hasBrief) return;
    saveWorkspaceState({
      originalText,
      items,
      contradictions,
      questions,
      replySourcedItemIds,
      checklistChecked,
      changeLog,
      replyText,
      proposedDiffs,
      newContradictions,
      readinessIfAllAccepted,
      isDemo: isDemoBrief,
    });
  }, [
    hasBrief,
    originalText,
    items,
    contradictions,
    questions,
    replySourcedItemIds,
    checklistChecked,
    changeLog,
    replyText,
    proposedDiffs,
    newContradictions,
    readinessIfAllAccepted,
    isDemoBrief,
  ]);

  const applyAnalyzeResult = (text, data, { asDemo = false } = {}) => {
    setOriginalText(text);
    setInputText(text);
    setItems(data.items || []);
    setContradictions(data.contradictions || []);
    setQuestions(data.questions || []);
    setReplySourcedItemIds([]);
    setChecklistChecked({});
    setChangeLog([]);
    setProposedDiffs([]);
    setNewContradictions([]);
    setReadinessIfAllAccepted(null);
    setReplyText(asDemo ? SAMPLE_REPLY_TEXT : "");
    setSelectedItemId(null);
    setAnalyzeError(null);
    setReplyError(null);
    setReplyAnalyzed(false);
    setIsDemoBrief(asDemo);
    setActiveTab("review");
  };

  const handleRunDemo = () => {
    setDemoMode(true);
    applyAnalyzeResult(
      SAMPLE_ANALYZE_REQUEST.text,
      cloneSample(SAMPLE_ANALYZE_RESPONSE),
      { asDemo: true }
    );
  };

  const handleAnalyze = async () => {
    setAnalyzeError(null);

    if (inputText.trim().length === 0) {
      setAnalyzeError({
        code: "EMPTY_INPUT",
        message: "Request text cannot be empty or whitespace only.",
      });
      return;
    }

    if (inputText.length > MAX_INPUT_CHARS) {
      setAnalyzeError({
        code: "INPUT_TOO_LONG",
        message: `Request must be ${MAX_INPUT_CHARS.toLocaleString()} characters or fewer.`,
      });
      return;
    }

    if (demoMode) {
      handleRunDemo();
      return;
    }

    setAnalyzing(true);
    try {
      const data = await analyzeRequest(inputText);
      applyAnalyzeResult(inputText, data, { asDemo: false });
      setHealthStatus("ok");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAnalyzeError({ code: err.code, message: err.message });
        if (err.status === 0) setHealthStatus("offline");
      } else {
        setAnalyzeError({
          code: "INTERNAL_ERROR",
          message: "Failed to analyze request.",
        });
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleClearBrief = () => {
    clearWorkspaceState();
    setOriginalText("");
    setInputText("");
    setItems([]);
    setContradictions([]);
    setQuestions([]);
    setReplySourcedItemIds([]);
    setChecklistChecked({});
    setChangeLog([]);
    setReplyText("");
    setProposedDiffs([]);
    setNewContradictions([]);
    setReadinessIfAllAccepted(null);
    setSelectedItemId(null);
    setAnalyzeError(null);
    setReplyError(null);
    setReplyAnalyzed(false);
    setDrawerOpen(false);
    setIsDemoBrief(false);
    setActiveTab("input");
  };

  const handleContradictionDecision = (contraId, decision) => {
    setContradictions((prev) =>
      prev.map((c) => (c.id === contraId ? { ...c, user_decision: decision } : c))
    );
    setNewContradictions((prev) =>
      prev.map((c) => (c.id === contraId ? { ...c, user_decision: decision } : c))
    );
  };

  // Contract Rule 5: User edits set edited_by_user: true.
  const handleUpdateItem = (itemId, patch) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? {
              ...item,
              ...patch,
              edited_by_user: true,
              downgrade_reason: null,
            }
          : item
      )
    );
  };

  const handleAddItem = (newFields) => {
    const id = getNextNumericId(items, "item_");
    setItems((prev) => [
      ...prev,
      {
        id,
        category: newFields.category,
        label: newFields.label,
        status: newFields.status,
        value: newFields.value,
        source_quote: null,
        note: newFields.note,
        start_idx: null,
        end_idx: null,
        verified_by_code: false,
        downgrade_reason: null,
        edited_by_user: true,
      },
    ]);
  };

  const handleToggleChecklist = (itemId) => {
    setChecklistChecked((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const handleAnalyzeReply = async () => {
    setReplyError(null);

    if (replyText.trim().length === 0) {
      setReplyError({
        code: "EMPTY_INPUT",
        message: "Please paste a client follow-up reply before analyzing.",
      });
      return;
    }

    if (replyText.length > MAX_INPUT_CHARS) {
      setReplyError({
        code: "INPUT_TOO_LONG",
        message: `Reply must be ${MAX_INPUT_CHARS.toLocaleString()} characters or fewer.`,
      });
      return;
    }

    if (demoMode) {
      const sample = cloneSample(SAMPLE_REPLY_UPDATE_RESPONSE);
      setReplyText((prev) => (prev.trim() ? prev : SAMPLE_REPLY_TEXT));
      setProposedDiffs(sample.proposed_diffs);
      setNewContradictions(sample.new_contradictions);
      setReadinessIfAllAccepted(sample.readiness_if_all_accepted);
      setReplyAnalyzed(true);
      return;
    }

    setReplyLoading(true);
    setReplyAnalyzed(false);
    try {
      const payload = buildCurrentBriefPayload(items, contradictions);
      const data = await submitReplyUpdate({
        originalText,
        currentBrief: payload,
        replyText,
      });
      setProposedDiffs(data.proposed_diffs || []);
      setNewContradictions(data.new_contradictions || []);
      setReadinessIfAllAccepted(data.readiness_if_all_accepted || null);
      setReplyAnalyzed(true);
      if (data.new_contradictions?.length > 0) {
        setContradictions((prev) => {
          const existingIds = new Set(prev.map((c) => c.id));
          const uniqueNew = data.new_contradictions.filter(
            (c) => !existingIds.has(c.id)
          );
          return [...prev, ...uniqueNew];
        });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setReplyError({ code: err.code, message: err.message });
      } else {
        setReplyError({
          code: "INTERNAL_ERROR",
          message: "Failed to analyze client reply.",
        });
      }
    } finally {
      setReplyLoading(false);
    }
  };

  const applyDiffDecision = (diff, decision, currentItems, currentLog) => {
    let resolvedItemId = diff.item_id;
    let nextItems = currentItems;
    const newlyReplySourced = [];
    const resolvedContraIds = diff.resolves_contradiction_ids || [];

    if (decision === "accepted") {
      // Contract Rule 7: unverified diff must have new_status: "unclear".
      const safeStatus = diff.verified_by_code ? diff.new_status : "unclear";
      if (resolvedItemId) {
        nextItems = currentItems.map((item) =>
          item.id === resolvedItemId
            ? {
                ...item,
                status: safeStatus,
                value: diff.new_value,
                source_quote: diff.reply_quote,
                start_idx: diff.start_idx,
                end_idx: diff.end_idx,
                verified_by_code: diff.verified_by_code,
                downgrade_reason: diff.verified_by_code
                  ? null
                  : "Reply quote could not be verified verbatim.",
                edited_by_user: false,
              }
            : item
        );
        newlyReplySourced.push(resolvedItemId);
      } else {
        resolvedItemId = getNextNumericId(currentItems, "item_");
        nextItems = [
          ...currentItems,
          {
            id: resolvedItemId,
            category: diff.category,
            label: diff.field,
            status: safeStatus,
            value: diff.new_value,
            source_quote: diff.reply_quote,
            note: null,
            start_idx: diff.start_idx,
            end_idx: diff.end_idx,
            verified_by_code: diff.verified_by_code,
            downgrade_reason: diff.verified_by_code
              ? null
              : "Reply quote could not be verified verbatim.",
            edited_by_user: false,
          },
        ];
        newlyReplySourced.push(resolvedItemId);
      }
    }

    const logEntry = {
      id: getNextNumericId(currentLog, "log_"),
      diff_id: diff.id,
      item_id: resolvedItemId || diff.field,
      field: diff.field,
      old_value: diff.old_value,
      new_value: diff.new_value,
      reply_quote: diff.reply_quote,
      decision,
      decided_at: new Date().toISOString(),
    };

    return {
      nextItems,
      nextLog: [...currentLog, logEntry],
      newlyReplySourced,
      resolvedContraIds: decision === "accepted" ? resolvedContraIds : [],
    };
  };

  const handleDecideDiff = (diffId, decision) => {
    const target = proposedDiffs.find((d) => d.id === diffId);
    if (!target || target.user_decision !== "pending") return;

    const { nextItems, nextLog, newlyReplySourced, resolvedContraIds } =
      applyDiffDecision(target, decision, items, changeLog);

    setItems(nextItems);
    setChangeLog(nextLog);
    if (newlyReplySourced.length > 0) {
      setReplySourcedItemIds((prev) => [
        ...new Set([...prev, ...newlyReplySourced]),
      ]);
    }
    if (resolvedContraIds.length > 0) {
      const resolvedSet = new Set(resolvedContraIds);
      setContradictions((prev) =>
        prev.map((c) =>
          resolvedSet.has(c.id) ? { ...c, user_decision: "dismissed" } : c
        )
      );
    }
    setProposedDiffs((prev) =>
      prev.map((d) =>
        d.id === diffId ? { ...d, user_decision: decision } : d
      )
    );
  };

  const handleAcceptAllPending = () => {
    const pending = proposedDiffs.filter((d) => d.user_decision === "pending");
    if (pending.length === 0) return;

    let runningItems = items;
    let runningLog = changeLog;
    const allReplyIds = [];
    const allResolvedContras = [];

    for (const diff of pending) {
      const result = applyDiffDecision(
        diff,
        "accepted",
        runningItems,
        runningLog
      );
      runningItems = result.nextItems;
      runningLog = result.nextLog;
      allReplyIds.push(...result.newlyReplySourced);
      allResolvedContras.push(...result.resolvedContraIds);
    }

    setItems(runningItems);
    setChangeLog(runningLog);
    if (allReplyIds.length > 0) {
      setReplySourcedItemIds((prev) => [...new Set([...prev, ...allReplyIds])]);
    }
    if (allResolvedContras.length > 0) {
      const resolvedSet = new Set(allResolvedContras);
      setContradictions((prev) =>
        prev.map((c) =>
          resolvedSet.has(c.id) ? { ...c, user_decision: "dismissed" } : c
        )
      );
    }
    setProposedDiffs((prev) =>
      prev.map((d) =>
        d.user_decision === "pending" ? { ...d, user_decision: "accepted" } : d
      )
    );
  };

  const handleJumpToEditor = (itemId) => {
    setEditorTarget((prev) => ({ id: itemId, nonce: prev.nonce + 1 }));
    setActiveTab("editor");
  };

  const handleSelectLinkedItem = (itemId) => {
    setSelectedItemId(itemId);
    setActiveTab("review");
    window.setTimeout(() => {
      document
        .getElementById(`review-card-${itemId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  if (route === "/login" || route === "/register") {
    return (
      <AuthPage
        mode={route === "/register" ? "register" : "login"}
        onNavigate={navigate}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  return (
    <div className="app-shell">
      <Header
        healthStatus={healthStatus}
        onRecheckHealth={checkBackendHealth}
        demoMode={demoMode}
        onToggleDemoMode={() => setDemoMode((prev) => !prev)}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        hasBrief={hasBrief}
        onClearBrief={handleClearBrief}
        onGoHome={() => {
          navigate("/");
          setActiveTab("input");
        }}
        user={authUser}
        onOpenAuth={() => navigate("/login")}
        onSignOut={handleSignOut}
      />

      <main className="app-main">
        {isDemoBrief && hasBrief && activeTab !== "input" && (
          <div className="demo-strip" role="note">
            <span>
              Viewing <strong>Offline Demo Data</strong> from{" "}
              <code>contracts/samples/</code>. Switch off Demo Mode and paste a
              request to call your live backend.
            </span>
            <button
              type="button"
              className="btn btn-xs btn-ghost"
              onClick={() => setActiveTab("input")}
            >
              Paste real request
            </button>
          </div>
        )}

        {hasBrief && activeTab !== "input" && (
          <section className="workspace-bar" aria-label="Brief readiness and navigation">
            <div className="readiness-summary">
              <div className="readiness-top-line">
                <span className="readiness-headline">
                  <strong>
                    {readiness.confirmed} of {readiness.total}
                  </strong>{" "}
                  key decisions confirmed
                </span>
                <span className="readiness-pct">{readiness.percent}%</span>
              </div>
              <div className="readiness-track" aria-hidden="true">
                <div
                  className="readiness-fill"
                  style={{ width: `${readiness.percent}%` }}
                />
              </div>
              <div className="readiness-stats">
                <span className="stat-chip stat-confirmed">
                  {readiness.confirmed} Confirmed
                </span>
                <span className="stat-chip stat-unclear">
                  {readiness.unclear} Unclear
                </span>
                <span className="stat-chip stat-missing">
                  {readiness.missing} Missing
                </span>
                {readiness.activeContradictions > 0 && (
                  <span className="stat-chip stat-danger">
                    {readiness.activeContradictions} Conflict
                    {readiness.activeContradictions === 1 ? "" : "s"}
                  </span>
                )}
                {readiness.highImpactBlockers > 0 && (
                  <span className="stat-chip stat-danger">
                    {readiness.highImpactBlockers} High-Impact Blocker
                    {readiness.highImpactBlockers === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </div>

            <div className="workspace-nav">
              <nav className="nav-tabs" role="tablist" aria-label="Workspace panels">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "review"}
                  className={`nav-tab ${activeTab === "review" ? "nav-tab-active" : ""}`}
                  onClick={() => setActiveTab("review")}
                >
                  <SplitColumnsIcon size={16} />
                  <span>Review</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "editor"}
                  className={`nav-tab ${activeTab === "editor" ? "nav-tab-active" : ""}`}
                  onClick={() => setActiveTab("editor")}
                >
                  <FileTextIcon size={16} />
                  <span>Brief &amp; Checklist</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "questions"}
                  className={`nav-tab ${
                    activeTab === "questions" ? "nav-tab-active" : ""
                  }`}
                  onClick={() => setActiveTab("questions")}
                >
                  <HelpCircleIcon size={16} />
                  <span>Questions</span>
                  {questions.length > 0 && (
                    <span className="tab-count">{questions.length}</span>
                  )}
                </button>
              </nav>

              <button
                type="button"
                className="btn btn-primary btn-sm reply-trigger"
                onClick={() => setDrawerOpen(true)}
              >
                <MessageSquareIcon size={15} />
                <span>Reply Loop</span>
                {pendingDiffCount > 0 && (
                  <span className="btn-badge">{pendingDiffCount}</span>
                )}
              </button>
            </div>
          </section>
        )}

        {(!hasBrief || activeTab === "input") && (
          <InputPanel
            inputText={inputText}
            onChangeText={setInputText}
            onAnalyze={handleAnalyze}
            onRunDemo={handleRunDemo}
            loading={analyzing}
            error={analyzeError}
            onDismissError={() => setAnalyzeError(null)}
            demoMode={demoMode}
            hasBrief={hasBrief}
            onBackToReview={() => setActiveTab("review")}
          />
        )}

        {hasBrief && activeTab === "review" && (
          <SplitScreenReview
            originalText={originalText}
            items={items}
            contradictions={contradictions}
            replySourcedItemIds={replySourcedItemIds}
            selectedItemId={selectedItemId}
            onSelectItem={setSelectedItemId}
            onContradictionDecision={handleContradictionDecision}
            onJumpToEditor={handleJumpToEditor}
          />
        )}

        {hasBrief && activeTab === "editor" && (
          <BriefEditor
            key={editorTarget.nonce}
            items={items}
            contradictions={contradictions}
            readiness={readiness}
            checklistChecked={checklistChecked}
            onToggleChecklist={handleToggleChecklist}
            onUpdateItem={handleUpdateItem}
            onAddItem={handleAddItem}
            initialEditingId={editorTarget.id}
          />
        )}

        {hasBrief && activeTab === "questions" && (
          <QuestionsPanel
            questions={questions}
            items={items}
            contradictions={contradictions}
            readiness={readiness}
            onSelectLinkedItem={handleSelectLinkedItem}
          />
        )}
      </main>

      <footer className="app-footer">
        <span>
          BriefReady — Team Infinite Reboots · Verbatim quote checks run on the
          backend; browser stores drafts locally only.
        </span>
      </footer>

      <ReplyLoopDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        replyText={replyText}
        onChangeReplyText={setReplyText}
        onAnalyzeReply={handleAnalyzeReply}
        loading={replyLoading}
        error={replyError}
        replyAnalyzed={replyAnalyzed}
        onDismissError={() => setReplyError(null)}
        proposedDiffs={proposedDiffs}
        newContradictions={newContradictions}
        readinessIfAllAccepted={readinessIfAllAccepted}
        changeLog={changeLog}
        onDecideDiff={handleDecideDiff}
        onAcceptAllPending={handleAcceptAllPending}
        onContradictionDecision={handleContradictionDecision}
        demoMode={demoMode}
      />
    </div>
  );
}
