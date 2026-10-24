import { EVIDENCE_ORDER, EVIDENCE_TONE, RATING_TONE, type Evidence, type Rating } from "@/lib/apothecary";

/** Five-step evidence meter: filled bars for strong → traditional; a struck mark for evidence against. */
export function EvidenceBadge({ e, label, compact = false }: { e: Evidence; label: string; compact?: boolean }) {
  const tone = EVIDENCE_TONE[e];
  const filled = e === "against" ? 0 : 4 - EVIDENCE_ORDER.indexOf(e);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap" style={{ color: tone }} title={label}>
      <span className="inline-flex gap-[2px]" aria-hidden>
        {e === "against" ? (
          <span className="font-mono text-xs">✕</span>
        ) : (
          [0, 1, 2, 3].map((i) => <span key={i} className="w-[5px] h-3" style={{ background: i < filled ? tone : "var(--paper-3)" }} />)
        )}
      </span>
      {!compact && <span className="label !text-[0.6rem]">{label}</span>}
      {compact && <span className="sr-only">{label}</span>}
    </span>
  );
}

export function SafetyStamp({ rating, label }: { rating: Rating; label: string }) {
  return (
    <span className="stamp !rotate-0" style={{ color: RATING_TONE[rating] }}>
      {label}
    </span>
  );
}
