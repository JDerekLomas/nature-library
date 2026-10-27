"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { listSaved, removeSaved, updateNote, type SavedItem } from "@/lib/me/saved";
import MeShell, { MeHeading } from "./MeShell";

/** The reader's medicine cabinet and list. */
export default function Saved() {
  return <MeShell>{() => <Body />}</MeShell>;
}

function Body() {
  const lang = useLang();
  const t = useT().me;
  const s = t.saved;
  const [items, setItems] = useState<SavedItem[] | null>(null);
  useEffect(() => {
    listSaved().then(setItems);
  }, []);
  const drop = async (id: string) => {
    setItems((xs) => xs?.filter((x) => x.id !== id) ?? null);
    await removeSaved(id);
  };
  if (!items) return <p className="label text-ink-2">{t.loading}</p>;
  const cabinet = items.filter((x) => x.kind === "remedy");
  const list = items.filter((x) => x.kind === "species");
  const Shelf = ({ title, rows, empty, browse }: { title: string; rows: SavedItem[]; empty: string; browse?: [string, string] }) => (
    <section className="mb-14">
      <div className="flex items-baseline justify-between border-b-[3px] border-double border-ink pb-2 mb-5">
        <h2 className="font-display text-3xl">
          {title} <span className="text-ink-2 text-xl">· {rows.length}</span>
        </h2>
        {browse && (
          <Link href={lp(lang, browse[0])} className="link-ink text-sm">
            {browse[1]}
          </Link>
        )}
      </div>
      {!rows.length ? (
        <p className="text-ink-2 max-w-[60ch]">{empty}</p>
      ) : (
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {rows.map((x) => (
            <li key={x.id} className="bg-card border rule p-3 flex gap-3">
              <Link href={lp(lang, x.href)} className="w-20 h-24 shrink-0 bg-paper-3 overflow-hidden">
                {x.img && <img src={x.img} alt="" loading="lazy" className="w-full h-full object-cover" />}
              </Link>
              <div className="min-w-0 flex-1 flex flex-col">
                <Link href={lp(lang, x.href)} className="leading-tight hover:text-moss">
                  {x.title}
                </Link>
                {x.sci && <p className="latin text-sm text-ink-2 leading-tight">{x.sci}</p>}
                <textarea
                  defaultValue={x.note ?? ""}
                  placeholder={s.notePh}
                  aria-label={s.note}
                  rows={2}
                  onBlur={(e) => e.target.value !== (x.note ?? "") && updateNote(x.id, e.target.value)}
                  className="mt-2 w-full bg-transparent border-b rule text-sm py-1 outline-none focus:border-moss resize-none"
                />
                <button onClick={() => drop(x.id)} className="label !text-[0.55rem] text-ink-2 hover:text-stamp self-end mt-auto pt-1">
                  {s.remove}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
  return (
    <div>
      <MeHeading title={s.title} lede={s.lede} />
      <Shelf title={s.cabinet} rows={cabinet} empty={s.cabinetEmpty} browse={["/apothecary", s.browse]} />
      <Shelf title={s.list} rows={list} empty={s.listEmpty} />
    </div>
  );
}
