import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp, LOCALE } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { MIGRANTS, TRACKED, GROUPS, SOURCES, faceOf, smallFace, getMigrant, getTracked, nameOf, type Group } from "@/lib/migrations";
import Face from "@/components/migrations/Face";
import YearInMotion from "@/components/migrations/YearInMotion";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).migrations;
  return { title: t.title, description: t.metaDesc };
}

const PER = 150;
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default async function MigrationsPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ g?: string; k?: string; q?: string; p?: string }> }) {
  const lang = asLang((await params).lang);
  const t = dict(lang).migrations;
  const L = (p: string) => lp(lang, p);
  const nf = (n: number) => n.toLocaleString(LOCALE[lang]);
  const sp = await searchParams;
  const present = GROUPS.filter((g) => MIGRANTS.some((m) => m.group === g));
  const group = (present as string[]).includes(sp.g ?? "") ? (sp.g as Group) : present[0] ?? "birds";
  const q = fold((sp.q ?? "").trim().slice(0, 80));
  // a name filter looks through every group; otherwise one group at a time
  const pool = q ? MIGRANTS.filter((m) => fold(`${m.sci} ${m.en ?? ""} ${m.es ?? ""} ${m.family ?? ""}`).includes(q)) : MIGRANTS.filter((m) => m.group === group);
  const kinds = [...new Set(MIGRANTS.filter((m) => m.group === group).flatMap((m) => m.kinds))].sort((a, b) => (t.kinds[a] ?? a).localeCompare(t.kinds[b] ?? b));
  const kind = !q && kinds.includes(sp.k ?? "") ? sp.k! : "";
  const list = (kind ? pool.filter((m) => m.kinds.includes(kind)) : pool).slice().sort((a, b) => nameOf(a, lang).localeCompare(nameOf(b, lang), LOCALE[lang]));
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const page = Math.min(pages, Math.max(1, Number(sp.p) || 1));
  const shown = list.slice((page - 1) * PER, page * PER);
  const href = (o: { g?: string; k?: string; p?: number; q?: string }) => {
    const u = new URLSearchParams();
    const g = o.g ?? group;
    if (o.q) u.set("q", o.q);
    else if (g !== present[0]) u.set("g", g);
    if (o.k) u.set("k", o.k);
    if (o.p && o.p > 1) u.set("p", String(o.p));
    const s = u.toString();
    return L(`/migrations${s ? `?${s}` : ""}`) + "#register";
  };
  const tracked = TRACKED.slice().sort((a, b) => b.maxKm - a.maxKm);
  const noFace = (sci: string) => <span className="w-full h-full flex items-center justify-center latin text-ink-2 px-3 text-center">{sci}</span>;

  return (
    <div>
      <section className="night">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-8 pb-12">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
            <h1 className="font-display text-[clamp(2.4rem,5vw,4rem)] leading-none">{t.heading}</h1>
            <p className="text-[#c9c2a8] max-w-[52ch] text-sm leading-relaxed pb-1">{t.intro}</p>
          </div>
          <div className="mt-6">
            <YearInMotion />
          </div>
        </div>
      </section>

      {tracked.length > 0 && (
        <section className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-14">
          <h2 className="font-display text-3xl">{t.tracked}</h2>
          <p className="mt-2 text-ink-2 max-w-[70ch]">{t.trackedNote}</p>
          <ul className="mt-8 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-x-5 gap-y-9">
            {tracked.map((s) => {
              const m = getMigrant(s.page);
              const f = faceOf(s.page, s.slug);
              const name = nameOf(m ?? s, lang);
              return (
                <li key={s.slug}>
                  <Link href={L(`/migrations/${s.page}`)} className="group block">
                    <div className="aspect-[4/3] overflow-hidden bg-paper-3 border rule">
                      {f ? (
                        <Face src={f.img} alt={name} className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500" fallback={noFace(s.sci)} />
                      ) : (
                        noFace(s.sci)
                      )}
                    </div>
                    <p className="mt-2 leading-tight group-hover:text-moss">{name}</p>
                    <p className="text-sm text-ink-2 latin leading-tight">{s.sci}</p>
                    <p className="font-mono text-[0.65rem] text-ink-2 mt-1">
                      {t.farthest(nf(s.maxKm))} · {t.animals(s.individuals)}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {MIGRANTS.length > 0 && (
        <section id="register" className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-20 scroll-mt-28">
          <h2 className="font-display text-3xl">{t.register}</h2>
          <p className="mt-2 text-ink-2 max-w-[70ch]">{t.registerNote}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-ink pb-3">
            <nav className="flex flex-wrap gap-x-5 gap-y-1" aria-label={t.register}>
              {present.map((g) => (
                <Link key={g} href={href({ g })} aria-current={!q && g === group ? "page" : undefined} className={!q && g === group ? "text-moss underline underline-offset-8 decoration-2" : "hover:text-moss"}>
                  {t.groups[g]}
                </Link>
              ))}
            </nav>
            <form action={L("/migrations")} className="ml-auto flex items-center border-b border-ink/60 focus-within:border-moss">
              <input name="q" defaultValue={sp.q ?? ""} placeholder={t.filter} aria-label={t.filter} className="bg-transparent outline-none py-1 px-1 text-sm w-48 placeholder:text-ink-2" />
            </form>
          </div>
          {!q && kinds.length > 1 && (
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <Link href={href({})} className={`border px-2.5 py-1 ${!kind ? "border-moss text-moss" : "rule hover:border-moss"}`}>
                {t.anyKind}
              </Link>
              {kinds.map((k) => (
                <Link key={k} href={href({ k })} className={`border px-2.5 py-1 ${k === kind ? "border-moss text-moss" : "rule hover:border-moss"}`}>
                  {t.kinds[k] ?? k}
                </Link>
              ))}
            </div>
          )}
          {shown.length === 0 && <p className="mt-8 text-ink-2">{t.none}</p>}
          <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8">
            {shown.map((m) => (
              <li key={m.slug} className="border-b rule">
                <Link href={L(`/migrations/${m.slug}`)} className="flex items-center gap-3 py-2 group">
                  <span className="w-14 h-14 shrink-0 overflow-hidden bg-paper-3">
                    {faceOf(m.slug) && <Face src={smallFace(faceOf(m.slug)!.img)} alt="" className="w-full h-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block group-hover:text-moss">
                      {nameOf(m, lang)}
                      {getTracked(m.slug) && <span className="label !text-[0.55rem] text-rust ml-2">{t.hasTrack}</span>}
                    </span>
                    <span className="block text-sm text-ink-2">
                      <i>{m.sci}</i>
                      {m.kinds.length > 0 && ` · ${m.kinds.map((k) => (t.kinds[k] ?? k).toLowerCase()).join(", ")}`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="mt-8 flex items-center gap-6 text-sm">
              {page > 1 ? <Link href={href({ k: kind, p: page - 1, q: sp.q })} className="link-ink">{t.prev}</Link> : <span className="text-ink-2/50">{t.prev}</span>}
              <span className="label text-ink-2">{t.pageOf(page, pages)}</span>
              {page < pages ? <Link href={href({ k: kind, p: page + 1, q: sp.q })} className="link-ink">{t.next}</Link> : <span className="text-ink-2/50">{t.next}</span>}
            </div>
          )}
          <div className="mt-16 pt-6 border-t border-ink">
            <p className="label text-ink-2">{t.sources}</p>
            <ul className="mt-4 grid md:grid-cols-2 gap-x-10 gap-y-4 text-sm text-ink-2">
              {Object.entries(SOURCES).map(([k, src]) => (
                <li key={k}>
                  {src.citation || src.title}{" "}
                  {src.url && (
                    <a href={src.url} target="_blank" rel="noreferrer" className="link-ink break-all">
                      {src.url.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                    </a>
                  )}
                  {src.licence && <span className="block text-xs mt-0.5">{src.licence}</span>}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
