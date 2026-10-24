"use client";

import { useLang, useT } from "@/i18n/LangProvider";
import { rankOf, SEALS, type Tally } from "@/lib/me/naturalist";

/** Rank, level and the bar towards the next rank. */
export function RankBar({ xp }: { xp: number }) {
  const lang = useLang();
  const t = useT().me;
  const r = rankOf(xp, lang);
  return (
    <div>
      <p className="flex items-baseline gap-3">
        <span className="stamp text-moss !rotate-0">{t.level(r.level)}</span>
        <span className="font-display text-3xl text-moss">{r.name}</span>
      </p>
      <div className="mt-3 h-2.5 bg-paper-3 border border-ink/40 overflow-hidden" role="progressbar" aria-valuenow={Math.round(r.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-gradient-to-r from-leaf to-moss transition-[width] duration-700" style={{ width: `${Math.max(2, r.progress * 100)}%` }} />
      </div>
      <p className="label text-ink-2 mt-2 !text-[0.6rem]">{r.next ? t.xpTo(xp, r.ceil, r.next) : t.xpMax(xp)}</p>
    </div>
  );
}

/** The seals: earned ones pressed in moss, the rest faint with how to earn them. */
export function Seals({ tally }: { tally: Tally }) {
  const lang = useLang();
  const t = useT().me;
  return (
    <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {SEALS.map((s) => {
        const got = s.earned(tally);
        return (
          <li key={s.id} className={`border p-3 text-center ${got ? "border-moss bg-card" : "rule opacity-60"}`} title={s.how[lang]}>
            <SealMark on={got} />
            <p className={`mt-2 leading-tight text-[0.95rem] ${got ? "text-moss" : ""}`}>{s.name[lang]}</p>
            <p className="text-[0.72rem] text-ink-2 leading-snug mt-1">{s.how[lang]}</p>
            <span className="sr-only">{got ? "✓" : t.howToEarn}</span>
          </li>
        );
      })}
    </ul>
  );
}

function SealMark({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" className={`mx-auto ${on ? "text-moss" : "text-ink-2"}`} aria-hidden>
      <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={on ? "0" : "3 3"} />
      <circle cx="24" cy="24" r="15" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1" opacity={on ? 0.9 : 0.6} />
      {on && <path d="M17 24.5l4.5 4.5L31 19.5" fill="none" stroke="var(--paper)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}
