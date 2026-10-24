"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";

export interface Ix {
  drug: string;
  slug: string;
  remedy: string;
  sci: string;
  effect: string;
  severity: "minor" | "moderate" | "major";
}

const SEV_TONE = { major: "var(--stamp)", moderate: "var(--rust)", minor: "var(--ochre)" };
const SEV_ORDER = ["major", "moderate", "minor"];

// common names for drugs and classes, so "blood thinner" finds warfarin
const ALIASES: Record<string, string[]> = {
  "blood thinner": ["warfarin", "anticoagulant", "antiplatelet", "aspirin", "clopidogrel", "heparin"],
  anticoagulant: ["warfarin", "anticoagulant", "heparin", "apixaban", "rivaroxaban", "dabigatran"],
  "the pill": ["oral contraceptive", "contraceptive", "hormonal contraceptive"],
  "birth control": ["oral contraceptive", "contraceptive", "hormonal contraceptive"],
  antidepressant: ["ssri", "snri", "maoi", "sertraline", "fluoxetine", "citalopram", "antidepressant", "tricyclic"],
  "blood pressure": ["antihypertensive", "ace inhibitor", "beta-blocker", "calcium channel"],
  diabetes: ["insulin", "metformin", "antidiabetic", "sulfonylurea", "hypoglycaemic", "hypoglycemic"],
  "sleeping pill": ["sedative", "benzodiazepine", "hypnotic", "zolpidem"],
  píldora: ["oral contraceptive", "contraceptive"],
  anticoagulante: ["warfarin", "anticoagulant"],
};

export default function InteractionChecker({ list }: { list: Ix[] }) {
  const lang = useLang();
  const t = useT().apothecary;
  const [q, setQ] = useState("");
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (s.length < 3) return null;
    const terms = [s, ...(ALIASES[s] ?? [])].map((x) => x.replace(/warfarina/, "warfarin"));
    return list
      .filter((x) => terms.some((k) => x.drug.toLowerCase().includes(k)))
      .sort((a, b) => SEV_ORDER.indexOf(a.severity) - SEV_ORDER.indexOf(b.severity) || a.remedy.localeCompare(b.remedy));
  }, [q, list]);
  return (
    <div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t.interactionsPh}
        aria-label={t.interactions}
        className="w-full max-w-[520px] bg-card border border-ink px-4 py-3 text-lg outline-none focus:border-moss"
      />
      {hits && !hits.length && <p className="mt-4 text-ink-2">{t.noInteractions}</p>}
      {hits && hits.length > 0 && (
        <ul className="mt-5 border-t rule">
          {hits.map((x, i) => (
            <li key={i} className="grid sm:grid-cols-[200px_110px_1fr] gap-x-5 gap-y-1 py-3 border-b rule">
              <Link href={lp(lang, `/apothecary/${x.slug}`)} className="hover:text-moss leading-tight">
                {x.remedy} <span className="block latin text-sm text-ink-2">{x.sci}</span>
              </Link>
              <span className="label !text-[0.6rem]" style={{ color: SEV_TONE[x.severity] }}>
                {t.severity[x.severity]} · {x.drug}
              </span>
              <span className="text-[0.95rem] leading-snug">{x.effect}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
