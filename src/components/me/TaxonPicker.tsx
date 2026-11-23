"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/i18n/LangProvider";
import { searchTaxa, type TaxonHit } from "@/lib/me/taxa";
import { searchPacks } from "@/lib/near";
import { isOffline } from "@/lib/offline/db";

// the groups a picker can be narrowed to, as the journal names them
const GRP: Record<string, string> = { Aves: "bird", Mammalia: "mammal", Reptilia: "reptile", Amphibia: "amphibian", Insecta: "insect", Plantae: "plant", Fungi: "fungus" };

/** Type a name, pick a species. Any living thing iNaturalist knows. */
export default function TaxonPicker({
  onPick,
  placeholder,
  iconic,
  autoFocus,
  clearOnPick = false,
  onFreeText,
}: {
  onPick: (h: TaxonHit) => void;
  placeholder: string;
  iconic?: string;
  autoFocus?: boolean;
  clearOnPick?: boolean;
  /** lets the reader log a name as written when the species cannot be looked up (no signal, not in a field pack) */
  onFreeText?: (name: string) => void;
}) {
  const lang = useLang();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<TaxonHit[]>([]);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [local, setLocal] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) return setHits([]);
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      // with signal: iNaturalist's whole tree. Without: the species in the reader's field packs.
      let h: TaxonHit[] = [];
      let local = isOffline();
      if (!local) {
        try {
          h = await searchTaxa(q, lang, { iconic, signal: ctl.signal });
        } catch {
          if (ctl.signal.aborted) return;
          local = true;
        }
      }
      if (local) h = await searchPacks(q, iconic ? GRP[iconic] : undefined);
      if (ctl.signal.aborted) return;
      setHits(h);
      setHi(0);
      setOpen(true);
      setLocal(local);
    }, 220);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, lang, iconic]);

  useEffect(() => {
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const pick = (h: TaxonHit) => {
    onPick(h);
    setOpen(false);
    setQ(clearOnPick ? "" : h.common ?? h.sci);
    setHits([]);
  };

  return (
    <div ref={box} className="relative">
      <input
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => hits.length && setOpen(true)}
        onKeyDown={(e) => {
          if (!open || !hits.length) return;
          if (e.key === "ArrowDown") (e.preventDefault(), setHi((i) => Math.min(i + 1, hits.length - 1)));
          else if (e.key === "ArrowUp") (e.preventDefault(), setHi((i) => Math.max(i - 1, 0)));
          else if (e.key === "Enter") (e.preventDefault(), pick(hits[hi]));
          else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded={open}
        className="w-full bg-card border border-ink/60 px-3 py-2.5 outline-none focus:border-moss text-[1.02rem]"
      />
      {open && (hits.length > 0 || (local && q.trim().length >= 2)) && (
        <ul role="listbox" className="absolute z-40 mt-1 w-full max-h-[340px] overflow-auto bg-card border border-ink/70 shadow-[0_18px_40px_-20px_#0006]">
          {local && (
            <li className="px-3 py-1.5 text-xs text-ink-2 border-b rule normal-case tracking-normal font-serif">
              {lang === "es" ? "Sin cobertura: se busca en tus paquetes de campo." : "No signal: searching your field packs."}
            </li>
          )}
          {hits.map((h, i) => (
            <li key={h.inat_id} role="option" aria-selected={i === hi}>
              <button
                type="button"
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(h)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-left border-b rule last:border-0 ${i === hi ? "bg-paper-2" : ""}`}
              >
                <span className="w-10 h-10 shrink-0 bg-paper-3 overflow-hidden">{h.img && <img src={h.img} alt="" className="w-full h-full object-cover" />}</span>
                <span className="min-w-0">
                  <span className="block leading-tight truncate">{h.common ?? h.sci}</span>
                  <span className="block latin text-sm text-ink-2 truncate">{h.sci}</span>
                </span>
              </button>
            </li>
          ))}
          {local && onFreeText && q.trim().length >= 2 && (
            <li>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-paper-2"
                onClick={() => {
                  onFreeText(q.trim());
                  setOpen(false);
                  setHits([]);
                }}
              >
                {lang === "es" ? `Registrar «${q.trim()}» tal como está escrito` : `Log “${q.trim()}” as written`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
