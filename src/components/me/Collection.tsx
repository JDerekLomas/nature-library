"use client";

import { useState } from "react";
import { useLang, useT } from "@/i18n/LangProvider";
import { GROUPS, RARITIES, type Group, type Specimen } from "@/lib/me/naturalist";
import MeShell, { MeHeading } from "./MeShell";
import CollectionCard from "./CollectionCard";

type Sort = "newest" | "rarest" | "az";

export default function Collection() {
  const t = useT().me;
  return (
    <MeShell>
      {({ tally }) => {
        if (!tally) return <p className="label text-ink-2">{t.loading}</p>;
        return <Grid specimens={tally.specimens} />;
      }}
    </MeShell>
  );
}

export function Grid({ specimens, heading = true }: { specimens: Specimen[]; heading?: boolean }) {
  const lang = useLang();
  const t = useT().me;
  const [grp, setGrp] = useState<Group | null>(null);
  const [sort, setSort] = useState<Sort>("newest");
  // numbered in the order they were found, like a collector's book
  const order = new Map([...specimens].sort((a, b) => (a.first < b.first ? -1 : 1)).map((s, i) => [s.key, i + 1]));
  const present = GROUPS.filter((g) => specimens.some((s) => s.grp === g));
  let list = grp ? specimens.filter((s) => s.grp === grp) : specimens;
  list = [...list].sort((a, b) =>
    sort === "az"
      ? (a.common ?? a.sci).localeCompare(b.common ?? b.sci, lang)
      : sort === "rarest"
        ? RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || (a.observations ?? 0) - (b.observations ?? 0)
        : a.first < b.first ? 1 : -1
  );
  const xp = specimens.reduce((n, s) => n + s.xp, 0);
  return (
    <div>
      {heading && <MeHeading title={t.collection.title} lede={t.collection.lede(specimens.length, xp)} />}
      <div className="flex flex-wrap items-center gap-2 mb-6">
        <button className="chip" aria-pressed={grp === null} onClick={() => setGrp(null)}>
          {t.collection.all} · {specimens.length}
        </button>
        {present.map((g) => (
          <button key={g} className="chip" aria-pressed={grp === g} onClick={() => setGrp(g)}>
            {t.groups[g]} · {specimens.filter((s) => s.grp === g).length}
          </button>
        ))}
        <span className="ml-auto flex gap-1">
          {(["newest", "rarest", "az"] as Sort[]).map((k) => (
            <button key={k} className="chip !border-transparent" aria-pressed={sort === k} onClick={() => setSort(k)}>
              {t.collection.sort[k]}
            </button>
          ))}
        </span>
      </div>
      {!list.length && <p className="text-ink-2">{t.collection.empty}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {list.map((s) => (
          <CollectionCard key={s.key} s={s} first={s.first} times={s.times} no={order.get(s.key)} photo={s.photo} />
        ))}
      </div>
      <p className="text-xs text-ink-2 mt-8 max-w-[70ch]">{t.rarityHow}</p>
    </div>
  );
}
