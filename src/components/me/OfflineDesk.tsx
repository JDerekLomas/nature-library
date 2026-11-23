"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp, LOCALE } from "@/i18n/config";
import { deletePack, downloadPack, listPacks, PACK_GROUPS, type FieldPack } from "@/lib/near";
import { persist, usage } from "@/lib/offline/db";
import { discard, flush, onOutbox, pending, type OutboxItem } from "@/lib/offline/outbox";
import PlaceField, { type Spot } from "@/components/near/PlaceField";
import MeShell, { MeHeading } from "./MeShell";

const RADII = [5, 10, 25, 50];
const mb = (n: number) => (n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`);

/** Everything about using the library with no signal: installing it, field packs, and what is waiting to be sent. */
export default function OfflineDesk() {
  return <MeShell>{({ user }) => <Body uid={user.id} />}</MeShell>;
}

function Body({ uid }: { uid: string }) {
  const lang = useLang();
  const T = useT();
  const t = T.near.offline;
  const [packs, setPacks] = useState<FieldPack[] | null>(null);
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [place, setPlace] = useState("");
  const [geo, setGeo] = useState<Spot | null>(null);
  const [radius, setRadius] = useState(10);
  const [dl, setDl] = useState<{ state: "idle" | "saving" | "failed"; pct: number }>({ state: "idle", pct: 0 });
  const [store, setStore] = useState<{ used: number; quota: number } | null>(null);
  const [kept, setKept] = useState<boolean | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const refresh = useCallback(() => {
    listPacks().then(setPacks);
    pending(uid).then(setItems);
    usage().then(setStore);
  }, [uid]);
  useEffect(() => {
    refresh();
    // asking is harmless and, on an installed app, usually granted: it stops the phone clearing the journal's saved data
    persist().then(setKept);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    return onOutbox(refresh);
  }, [refresh]);

  const get = async () => {
    if (!geo) return;
    setDl({ state: "saving", pct: 0 });
    try {
      await downloadPack({ label: place || `${geo.lat}, ${geo.lon}`, lat: geo.lat, lon: geo.lon, radius }, PACK_GROUPS, lang, (p) => setDl({ state: "saving", pct: Math.round(p * 100) }));
      setDl({ state: "idle", pct: 0 });
      setPlace("");
      setGeo(null);
      refresh();
    } catch {
      setDl({ state: "failed", pct: 0 });
      refresh();
    }
  };
  const date = (at: number) => new Date(at).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "short", year: "numeric" });
  const count = (p: FieldPack) => Object.values(p.groups).reduce((n, g) => n + (g?.species.length ?? 0), 0);

  return (
    <div className="max-w-[860px]">
      <MeHeading title={t.title} lede={t.lede} />

      {/* waiting to be sent */}
      <section className="mb-12">
        <h2 className="font-display text-2xl border-b border-ink pb-2">{t.outboxTitle}</h2>
        {!items.length ? (
          <p className="text-ink-2 mt-3">{t.outboxEmpty}</p>
        ) : (
          <>
            <ul>
              {items.map((i) => (
                <li key={i.id} className="py-3 border-b rule flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="label text-ink-2 w-28 shrink-0">{t.outboxKinds[i.kind] ?? i.kind}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{i.title}</span>
                    <span className="block text-xs text-ink-2">
                      {new Date(i.at).toLocaleString(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" })}
                      {i.rows.length > 1 ? ` · ${i.rows.length} spp.` : ""}
                      {i.photo ? " · 📷" : ""}
                    </span>
                    {i.error && <span className="block text-xs text-stamp mt-0.5">{i.error}</span>}
                  </span>
                  <button
                    className="text-sm text-ink-2 hover:text-stamp underline"
                    onClick={async () => {
                      if (confirm(t.confirmDiscard)) await discard(i.id);
                    }}
                  >
                    {t.discard}
                  </button>
                </li>
              ))}
            </ul>
            <button
              className="btn btn-solid mt-4"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await flush();
                setBusy(false);
              }}
            >
              {busy ? t.syncing : t.syncNow}
            </button>
          </>
        )}
      </section>

      {/* field packs */}
      <section className="mb-12">
        <h2 className="font-display text-2xl border-b border-ink pb-2">{t.packsTitle}</h2>
        <p className="text-ink-2 mt-3 max-w-[64ch]">{t.packsLede}</p>
        <div className="mt-5 border border-ink/70 bg-card/60 p-4 sm:p-5 grid gap-4">
          <PlaceField label={t.packPlace} place={place} geo={geo} onPlace={setPlace} onGeo={setGeo} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="label text-ink-2 mr-1">{t.packRadius}</span>
            {RADII.map((r) => (
              <button key={r} type="button" className="chip" aria-pressed={radius === r} onClick={() => setRadius(r)}>
                {T.near.radius(r)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn btn-solid" disabled={!geo || dl.state === "saving"} onClick={get}>
              {dl.state === "saving" ? T.near.pack.saving(dl.pct) : `↓ ${t.packGet}`}
            </button>
            {dl.state === "failed" && <span className="text-sm text-stamp">{T.near.pack.failed}</span>}
          </div>
        </div>
        {packs && !packs.length && <p className="text-ink-2 mt-4">{t.packsEmpty}</p>}
        {packs && packs.length > 0 && (
          <ul className="mt-4 border-t rule">
            {packs.map((p) => (
              <li key={p.id} className="border-b rule py-3">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <button className="font-display text-xl text-left hover:text-moss" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                    {p.label}
                  </button>
                  <span className="text-sm text-ink-2 flex-1">{t.packMeta(count(p), p.radius, date(p.at))}</span>
                  <Link href={`${lp(lang, "/aquarium")}?lat=${p.lat}&lng=${p.lon}&r=${p.radius}&q=${encodeURIComponent(p.label)}#near`} className="text-sm underline">
                    {T.common.nav.find((n) => n.href === "/aquarium")?.label}
                  </Link>
                  <Link href={`${lp(lang, "/aviary")}?lat=${p.lat}&lng=${p.lon}&r=${p.radius}&q=${encodeURIComponent(p.label)}#near`} className="text-sm underline">
                    {T.common.nav.find((n) => n.href === "/aviary")?.label}
                  </Link>
                  <button
                    className="text-sm text-ink-2 hover:text-stamp underline"
                    onClick={async () => {
                      await deletePack(p.id);
                      refresh();
                    }}
                  >
                    {t.packDelete}
                  </button>
                </div>
                {open === p.id && (
                  <div className="mt-3 grid gap-3">
                    {(Object.entries(p.groups) as [keyof typeof T.near.groups, { species: { inat_id: number; common: string | null; sci: string }[] }][]).map(([g, v]) =>
                      v.species.length ? (
                        <div key={g}>
                          <p className="label text-ink-2">
                            {T.near.groups[g]} · {v.species.length}
                          </p>
                          <p className="text-sm leading-relaxed mt-1">
                            {v.species.slice(0, 40).map((s, i) => (
                              <span key={s.inat_id}>
                                {i > 0 && " · "}
                                <a href={lp(lang, `/taxon/${s.inat_id}`)} className="hover:text-moss">
                                  {s.common ?? s.sci}
                                </a>
                              </span>
                            ))}
                            {v.species.length > 40 && " …"}
                          </p>
                        </div>
                      ) : null
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* the app */}
      <section className="mb-12">
        <h2 className="font-display text-2xl border-b border-ink pb-2">{t.installTitle}</h2>
        {installed ? (
          <p className="text-moss mt-3">✓ {t.installed}</p>
        ) : (
          <ol className="mt-3 grid gap-1.5 list-decimal pl-5 text-ink-2">
            {(ios ? t.installIos : t.installAndroid).map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        )}
      </section>

      <section className="mb-12 grid sm:grid-cols-2 gap-8">
        <div>
          <h2 className="label text-ink-2 border-b rule pb-2">{t.worksTitle}</h2>
          <ul className="mt-3 grid gap-2 text-sm list-disc pl-5">
            {t.works.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="label text-ink-2 border-b rule pb-2">{t.needsTitle}</h2>
          <ul className="mt-3 grid gap-2 text-sm list-disc pl-5">
            {t.needs.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <h2 className="label text-ink-2 border-b rule pb-2">{t.storageTitle}</h2>
        {store && store.quota > 0 && <p className="text-sm mt-3">{t.storage(mb(store.used), mb(store.quota))}</p>}
        {kept !== null && <p className="text-sm text-ink-2 mt-1">{kept ? t.persisted : t.notPersisted}</p>}
      </section>
    </div>
  );
}
