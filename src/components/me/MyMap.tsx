"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { GROUPS, rarityOf, RARITY_TONE, type Group, type SightingRow } from "@/lib/me/naturalist";
import { speciesHref } from "@/lib/me/taxa";
import MeShell, { MeHeading } from "./MeShell";
import type { MapPoint } from "./MapView";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

/** Every pinned find on one map. */
export default function MyMap() {
  const t = useT().me;
  return (
    <MeShell>
      {({ tally }) => (
        <div>
          <MeHeading title={t.map.title} lede={t.map.lede} />
          {!tally ? <p className="label text-ink-2">{t.loading}</p> : <Body rows={tally.rows} />}
        </div>
      )}
    </MeShell>
  );
}

export function pointsOf(rows: SightingRow[], lang: "en" | "es"): MapPoint[] {
  return rows
    .filter((r) => r.lat != null && r.lon != null)
    .map((r) => ({
      lat: r.lat!,
      lon: r.lon!,
      title: r.common ?? r.sci,
      sub: [new Date(r.seen_at).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" }), r.place].filter(Boolean).join(" · "),
      img: r.photo_url || r.img,
      href: lp(lang, speciesHref(r)),
      tone: RARITY_TONE[rarityOf(r.observations)],
    }));
}

function Body({ rows }: { rows: SightingRow[] }) {
  const lang = useLang();
  const t = useT().me;
  const [grp, setGrp] = useState<Group | null>(null);
  const list = grp ? rows.filter((r) => r.grp === grp) : rows;
  const points = pointsOf(list, lang);
  const unpinned = list.length - points.length;
  const present = GROUPS.filter((g) => rows.some((r) => r.grp === g && r.lat != null));
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        <button className="chip" aria-pressed={grp === null} onClick={() => setGrp(null)}>
          {t.collection.all}
        </button>
        {present.map((g) => (
          <button key={g} className="chip" aria-pressed={grp === g} onClick={() => setGrp(g)}>
            {t.groups[g]}
          </button>
        ))}
      </div>
      <MapView points={points} height={560} />
      {!points.length && <p className="text-ink-2 mt-4 max-w-[60ch]">{t.map.empty}</p>}
      {unpinned > 0 && <p className="label text-ink-2 mt-3">{t.map.unpinned(unpinned)}</p>}
    </div>
  );
}
