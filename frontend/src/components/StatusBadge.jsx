import {
  AlertTriangleIcon,
  CheckCircleIcon,
  EditIcon,
  HelpCircleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "./Icons";

export function StatusBadge({ status, downgraded = false }) {
  if (downgraded) {
    return (
      <span className="badge badge-downgraded">
        <ShieldAlertIcon size={13} />
        <span>Unclear · Unverified</span>
      </span>
    );
  }

  if (status === "confirmed") {
    return (
      <span className="badge badge-confirmed">
        <CheckCircleIcon size={13} />
        <span>Confirmed</span>
      </span>
    );
  }

  if (status === "unclear") {
    return (
      <span className="badge badge-unclear">
        <AlertTriangleIcon size={13} />
        <span>Unclear</span>
      </span>
    );
  }

  return (
    <span className="badge badge-missing">
      <HelpCircleIcon size={13} />
      <span>Missing</span>
    </span>
  );
}

export function VerificationPill({ verified, downgraded = false, edited = false }) {
  if (edited) {
    return (
      <span className="pill pill-edited">
        <EditIcon size={12} />
        <span>Edited by you</span>
      </span>
    );
  }
  if (downgraded) {
    return (
      <span className="pill pill-downgraded">
        <ShieldAlertIcon size={12} />
        <span>Auto-downgraded</span>
      </span>
    );
  }
  if (verified) {
    return (
      <span className="pill pill-verified">
        <ShieldCheckIcon size={12} />
        <span>Quote verified</span>
      </span>
    );
  }
  return null;
}

export function ImpactBadge({ impact }) {
  const labels = {
    high: "High Impact",
    medium: "Medium Impact",
    low: "Low Impact",
  };
  return (
    <span className={`badge badge-impact-${impact}`}>
      {impact === "high" && <AlertTriangleIcon size={12} />}
      <span>{labels[impact] || impact}</span>
    </span>
  );
}

export function ContradictionBadge({ decision }) {
  if (decision === "confirmed") {
    return (
      <span className="badge badge-contradiction">
        <AlertTriangleIcon size={12} />
        <span>Conflict Confirmed</span>
      </span>
    );
  }
  if (decision === "dismissed") {
    return (
      <span className="badge badge-missing">
        <span>Dismissed</span>
      </span>
    );
  }
  return (
    <span className="badge badge-unclear">
      <AlertTriangleIcon size={12} />
      <span>Review Conflict</span>
    </span>
  );
}
