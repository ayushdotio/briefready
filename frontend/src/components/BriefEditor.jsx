import { useMemo, useState } from "react";
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  canShowVerifiedQuote,
  copyToClipboard,
  formatBriefAsMarkdown,
  formatChecklistAsText,
  getDisplayValue,
  groupItemsByCategory,
  isDowngradedItem,
} from "../utils/formatters";
import {
  CheckIcon,
  CopyIcon,
  EditIcon,
  FileTextIcon,
  ListChecksIcon,
  PlusIcon,
  XIcon,
} from "./Icons";
import { StatusBadge, VerificationPill } from "./StatusBadge";

export function BriefEditor({
  items,
  contradictions,
  readiness,
  checklistChecked,
  onToggleChecklist,
  onUpdateItem,
  onAddItem,
  initialEditingId = null,
}) {
  const [subView, setSubView] = useState("brief");
  const [editingId, setEditingId] = useState(initialEditingId);
  const [draft, setDraft] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newItem, setNewItem] = useState({
    category: "feature",
    label: "",
    status: "confirmed",
    value: "",
    note: "",
  });
  const [copiedKey, setCopiedKey] = useState(null);

  const grouped = useMemo(() => groupItemsByCategory(items), [items]);

  const startEdit = (item) => {
    setEditingId(item.id);
    setDraft({
      label: item.label,
      category: item.category,
      status: item.status,
      value: item.value ?? "",
      note: item.note ?? "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const saveEdit = (itemId) => {
    if (!draft || !draft.label.trim()) return;
    const cleanedValue =
      draft.status === "missing" ? null : draft.value.trim() || null;
    onUpdateItem(itemId, {
      label: draft.label.trim(),
      category: draft.category,
      status: draft.status,
      value: cleanedValue,
      note: draft.note.trim() || null,
    });
    cancelEdit();
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!newItem.label.trim()) return;
    onAddItem({
      category: newItem.category,
      label: newItem.label.trim(),
      status: newItem.status,
      value: newItem.status === "missing" ? null : newItem.value.trim() || null,
      note: newItem.note.trim() || null,
    });
    setNewItem({
      category: "feature",
      label: "",
      status: "confirmed",
      value: "",
      note: "",
    });
    setShowAddForm(false);
  };

  const handleCopy = async (key, text) => {
    try {
      await copyToClipboard(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const checkedCount = items.filter((i) => checklistChecked[i.id]).length;

  return (
    <section className="editor-panel" aria-label="Editable draft brief and checklist">
      <div className="panel-toolbar">
        <div className="segmented-control" role="tablist" aria-label="Brief view mode">
          <button
            type="button"
            role="tab"
            aria-selected={subView === "brief"}
            className={`seg-btn ${subView === "brief" ? "seg-btn-active" : ""}`}
            onClick={() => setSubView("brief")}
          >
            <FileTextIcon size={15} />
            <span>Draft Brief</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === "checklist"}
            className={`seg-btn ${subView === "checklist" ? "seg-btn-active" : ""}`}
            onClick={() => setSubView("checklist")}
          >
            <ListChecksIcon size={15} />
            <span>
              Checklist ({checkedCount}/{items.length})
            </span>
          </button>
        </div>

        <div className="toolbar-actions">
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            <PlusIcon size={14} />
            <span>Add Item</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() =>
              handleCopy(
                "brief",
                formatBriefAsMarkdown({ items, contradictions, readiness })
              )
            }
          >
            {copiedKey === "brief" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
            <span>{copiedKey === "brief" ? "Copied Brief!" : "Copy Brief"}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() =>
              handleCopy(
                "checklist",
                formatChecklistAsText(items, checklistChecked)
              )
            }
          >
            {copiedKey === "checklist" ? (
              <CheckIcon size={14} />
            ) : (
              <CopyIcon size={14} />
            )}
            <span>
              {copiedKey === "checklist" ? "Copied!" : "Copy Checklist"}
            </span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form className="add-item-card" onSubmit={handleAddSubmit}>
          <h3>Add Custom Requirement</h3>
          <p className="muted-sm">
            Manually added items are marked <strong>Edited by you</strong>.
          </p>
          <div className="form-grid">
            <label className="field">
              <span>Label</span>
              <input
                type="text"
                value={newItem.label}
                onChange={(e) => setNewItem({ ...newItem, label: e.target.value })}
                placeholder="e.g. Admin analytics dashboard"
                required
              />
            </label>
            <label className="field">
              <span>Category</span>
              <select
                value={newItem.category}
                onChange={(e) =>
                  setNewItem({ ...newItem, category: e.target.value })
                }
              >
                {CATEGORY_ORDER.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Status</span>
              <select
                value={newItem.status}
                onChange={(e) => setNewItem({ ...newItem, status: e.target.value })}
              >
                <option value="confirmed">Confirmed</option>
                <option value="unclear">Unclear</option>
                <option value="missing">Missing (To be confirmed)</option>
              </select>
            </label>
            <label className="field">
              <span>Value</span>
              <input
                type="text"
                value={newItem.value}
                onChange={(e) => setNewItem({ ...newItem, value: e.target.value })}
                disabled={newItem.status === "missing"}
                placeholder={
                  newItem.status === "missing"
                    ? "To be confirmed"
                    : "Agreed detail or leave blank for TBC"
                }
              />
            </label>
            <label className="field field-full">
              <span>Note (optional)</span>
              <input
                type="text"
                value={newItem.note}
                onChange={(e) => setNewItem({ ...newItem, note: e.target.value })}
                placeholder="Why this item matters or what needs confirmation"
              />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-sm btn-primary">
              Add to Brief
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setShowAddForm(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {subView === "brief" ? (
        <div className="brief-groups">
          {grouped.length === 0 ? (
            <div className="empty-card">
              <p>No brief items yet. Add one manually or analyze a request.</p>
            </div>
          ) : (
            grouped.map((group) => (
              <div key={group.category} className="brief-group-card">
                <div className="brief-group-header">
                  <h3>{group.title}</h3>
                  <span className="count-chip">{group.items.length}</span>
                </div>

                <div className="brief-group-items">
                  {group.items.map((item) => {
                    const isEditing = editingId === item.id;
                    const activeDraft = isEditing
                      ? draft || {
                          label: item.label,
                          category: item.category,
                          status: item.status,
                          value: item.value ?? "",
                          note: item.note ?? "",
                        }
                      : null;
                    const downgraded = isDowngradedItem(item);
                    const displayValue = getDisplayValue(item);

                    if (isEditing && activeDraft) {
                      return (
                        <div key={item.id} className="brief-item-editing">
                          <div className="form-grid">
                            <label className="field">
                              <span>Requirement Label</span>
                              <input
                                type="text"
                                value={activeDraft.label}
                                onChange={(e) =>
                                  setDraft({
                                    ...activeDraft,
                                    label: e.target.value,
                                  })
                                }
                              />
                            </label>
                            <label className="field">
                              <span>Category</span>
                              <select
                                value={activeDraft.category}
                                onChange={(e) =>
                                  setDraft({
                                    ...activeDraft,
                                    category: e.target.value,
                                  })
                                }
                              >
                                {CATEGORY_ORDER.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {CATEGORY_LABELS[cat]}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="field">
                              <span>Status</span>
                              <select
                                value={activeDraft.status}
                                onChange={(e) =>
                                  setDraft({
                                    ...activeDraft,
                                    status: e.target.value,
                                  })
                                }
                              >
                                <option value="confirmed">Confirmed</option>
                                <option value="unclear">Unclear</option>
                                <option value="missing">
                                  Missing (To be confirmed)
                                </option>
                              </select>
                            </label>
                            <label className="field">
                              <span>Agreed Value</span>
                              <input
                                type="text"
                                value={activeDraft.value}
                                disabled={activeDraft.status === "missing"}
                                onChange={(e) =>
                                  setDraft({
                                    ...activeDraft,
                                    value: e.target.value,
                                  })
                                }
                                placeholder="Leave blank for To be confirmed"
                              />
                            </label>
                            <label className="field field-full">
                              <span>Note</span>
                              <input
                                type="text"
                                value={activeDraft.note}
                                onChange={(e) =>
                                  setDraft({
                                    ...activeDraft,
                                    note: e.target.value,
                                  })
                                }
                                placeholder="Optional context or open question"
                              />
                            </label>
                          </div>
                          <p className="muted-xs">
                            Saving marks this item as <strong>Edited by you</strong>{" "}
                            and stops treating the old quote as proof.
                          </p>
                          <div className="form-actions">
                            <button
                              type="button"
                              className="btn btn-xs btn-primary"
                              onClick={() => saveEdit(item.id)}
                            >
                              <CheckIcon size={13} />
                              <span>Save Changes</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-xs btn-ghost"
                              onClick={cancelEdit}
                            >
                              <XIcon size={13} />
                              <span>Cancel</span>
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={item.id} className="brief-row">
                        <div className="brief-row-main">
                          <div className="brief-row-title-line">
                            <strong>{item.label}</strong>
                            <StatusBadge
                              status={item.status}
                              downgraded={downgraded}
                            />
                            <VerificationPill
                              verified={item.verified_by_code}
                              downgraded={downgraded}
                              edited={item.edited_by_user}
                            />
                          </div>
                          <div
                            className={`brief-row-value ${
                              displayValue === "To be confirmed" ? "value-tbc" : ""
                            }`}
                          >
                            {displayValue}
                            {item.status === "unclear" && item.value && (
                              <span className="still-open-tag"> (still open)</span>
                            )}
                          </div>
                          {canShowVerifiedQuote(item) && (
                            <div className="brief-row-quote">
                              Proof: &ldquo;{item.source_quote}&rdquo;
                            </div>
                          )}
                          {item.downgrade_reason && (
                            <div className="brief-row-warning">
                              {item.downgrade_reason}
                            </div>
                          )}
                          {item.note && (
                            <div className="brief-row-note">{item.note}</div>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-xs btn-ghost"
                          onClick={() => startEdit(item)}
                        >
                          <EditIcon size={13} />
                          <span>Edit</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="checklist-card">
          <div className="checklist-header">
            <div>
              <h3>Deliverables &amp; Scope Sign-Off Checklist</h3>
              <p className="muted-sm">
                Track which decisions you&apos;ve reviewed with the client. Unresolved
                items remain labeled <strong>To be confirmed</strong>.
              </p>
            </div>
            <span className="pill pill-locked">
              {checkedCount} of {items.length} checked
            </span>
          </div>

          <ul className="checklist-items">
            {items.map((item) => {
              const checked = Boolean(checklistChecked[item.id]);
              const downgraded = isDowngradedItem(item);
              const displayValue = getDisplayValue(item);

              return (
                <li
                  key={item.id}
                  className={`checklist-row ${checked ? "checklist-row-done" : ""}`}
                >
                  <label className="checklist-label">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleChecklist(item.id)}
                    />
                    <span className="checklist-content">
                      <span className="checklist-title-line">
                        <strong className={checked ? "line-through" : ""}>
                          {item.label}
                        </strong>
                        <StatusBadge status={item.status} downgraded={downgraded} />
                      </span>
                      <span
                        className={`checklist-value ${
                          displayValue === "To be confirmed" ? "value-tbc" : ""
                        }`}
                      >
                        {displayValue}
                        {item.status === "unclear" && item.value && " (still open)"}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
