// Display-side readiness summary matching Contract Rule 9.
export function computeReadinessSummary(items = [], contradictions = [], questions = []) {
  const confirmed = items.filter((item) => item.status === "confirmed").length;
  const unclear = items.filter((item) => item.status === "unclear").length;
  const missing = items.filter((item) => item.status === "missing").length;
  const downgraded = items.filter((item) => Boolean(item.downgrade_reason)).length;
  const edited = items.filter((item) => Boolean(item.edited_by_user)).length;
  const activeContradictions = contradictions.filter(
    (c) => c.user_decision !== "dismissed"
  ).length;
  const pendingContradictions = contradictions.filter(
    (c) => c.user_decision === "pending"
  ).length;
  const total = items.length;
  const percent = total > 0 ? Math.round((confirmed / total) * 100) : 0;

  // High-impact blockers count open high-impact questions (ignoring questions
  // linked solely to dismissed contradictions).
  const dismissedContraIds = new Set(
    contradictions.filter((c) => c.user_decision === "dismissed").map((c) => c.id)
  );
  const highImpactBlockers = questions.filter((q) => {
    if (q.impact !== "high") return false;
    if (q.contradiction_id && dismissedContraIds.has(q.contradiction_id)) {
      return false;
    }
    return true;
  }).length;

  return {
    confirmed,
    unclear,
    missing,
    downgraded,
    edited,
    activeContradictions,
    pendingContradictions,
    total,
    percent,
    highImpactBlockers,
  };
}
