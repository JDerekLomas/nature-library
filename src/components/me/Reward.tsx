"use client";

/* eslint-disable @next/next/no-img-element */
import { useT } from "@/i18n/LangProvider";
import { rarityOf, RARITY_TONE } from "@/lib/me/naturalist";
import type { Reward as R } from "@/lib/me/actions";

/** What a sighting earned: the card turns over if the species is new to the collection. */
export default function Reward({ rewards }: { rewards: R[] }) {
  const t = useT().me;
  const fresh = rewards.filter((r) => r.isNew);
  const total = rewards.reduce((n, r) => n + r.xp, 0);
  return (
    <div className="fade-up">
      <p className="font-display text-2xl text-moss">
        {fresh.length ? t.form.newFind : t.form.added} <span className="text-ochre">{t.form.xp(total)}</span>
      </p>
      {fresh.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {fresh.slice(0, 8).map(({ taxon, xp }) => {
            const rarity = rarityOf(taxon.observations);
            return (
              <div key={`${taxon.inat_id}${taxon.sci}`} className="w-[132px] bg-card p-1.5 border-2 reward-flip" style={{ borderColor: RARITY_TONE[rarity] }}>
                <p className="label !text-[0.55rem] px-0.5 pb-1 flex justify-between" style={{ color: RARITY_TONE[rarity] }}>
                  <span>{t.rarity[rarity]}</span>
                  <span>+{xp}</span>
                </p>
                <div className="aspect-square bg-paper-3 overflow-hidden">{taxon.img && <img src={taxon.img} alt="" className="w-full h-full object-cover" />}</div>
                <p className="text-sm leading-tight mt-1 truncate">{taxon.common ?? taxon.sci}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
