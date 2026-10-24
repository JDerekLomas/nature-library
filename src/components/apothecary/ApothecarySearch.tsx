"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLang } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";

export interface SearchItem {
  kind: "remedy" | "condition";
  href: string;
  title: string;
  sub: string;
  hay: string;
}

/** Instant search over remedies (names, synonyms, compounds) and conditions. */
export default function ApothecarySearch({ items, placeholder }: { items: SearchItem[]; placeholder: string }) {
  const lang = useLang();
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return [];
    return items
      .filter((i) => i.hay.includes(s))
      .sort((a, b) => Number(!a.title.toLowerCase().startsWith(s)) - Number(!b.title.toLowerCase().startsWith(s)) || (a.kind === "condition" ? -1 : 1))
      .slice(0, 12);
  }, [q, items]);
  return (
    <div className="relative max-w-[640px]">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-card border border-ink px-4 py-3 text-lg font-display outline-none focus:border-moss"
      />
      {hits.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full bg-card border border-ink/70 shadow-[0_18px_40px_-20px_#0006]">
          {hits.map((h) => (
            <li key={h.href}>
              <Link href={lp(lang, h.href)} className="flex items-baseline justify-between gap-4 px-4 py-2.5 border-b rule last:border-0 hover:bg-paper-2">
                <span>
                  {h.title} {h.kind === "remedy" && <span className="latin text-sm text-ink-2 ml-1">{h.sub}</span>}
                </span>
                {h.kind === "condition" && <span className="label !text-[0.55rem] text-moss shrink-0">{h.sub}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
