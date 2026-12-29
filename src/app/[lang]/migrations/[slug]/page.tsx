import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { SOURCES, faceOf, getMigrant, getTracked, nameOf, pageSlug } from "@/lib/migrations";
import { getBySci } from "@/lib/codex";
import MigrationView from "@/components/migrations/MigrationView";
import Face from "@/components/migrations/Face";

// pages are made from the library's own files: built on first visit, then kept
export const dynamic = "force-static";

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const pr = await params;
  const lang = asLang(pr.lang);
  const t = dict(lang).migrations;
  const m = getMigrant(pr.slug);
  const tr = getTracked(pr.slug);
  if (!m && !tr) return {};
  const name = nameOf(m ?? tr!, lang);
  const sci = m?.sci ?? tr!.sci;
  return { title: `${name} · ${t.title}`, description: `${name} (${sci}): ${t.throughYear.toLowerCase()}.` };
}

export default async function MigrationPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const pr = await params;
  const lang = asLang(pr.lang);
  const t = dict(lang).migrations;
  const L = (p: string) => lp(lang, p);
  // a study's older name for a species leads to the page under the register's name
  const page = pageSlug(pr.slug);
  if (page !== pr.slug) redirect(L(`/migrations/${page}`));
  const m = getMigrant(pr.slug);
  const tr = getTracked(pr.slug);
  if (!m && !tr) notFound();
  const sci = m?.sci ?? tr!.sci;
  const group = m?.group ?? tr!.group;
  const name = nameOf(m ?? tr!, lang);
  const face = faceOf(pr.slug, tr?.slug);
  const sheet = getBySci(sci);
  const facts = [t.groups[group], ...(m?.kinds ?? []).map((k) => t.kinds[k] ?? k), m?.family ?? null].filter(Boolean) as string[];

  return (
    <div className="night min-h-[calc(100vh-64px)]">
      <article className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-6 pb-16">
        <Link href={L("/migrations")} className="label text-[#a9a28a] hover:text-glow">
          {t.back}
        </Link>
        <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-4">
          {face && (
            <figure className="w-full sm:w-[300px] shrink-0">
              <Face src={face.img} alt={name} eager className="w-full aspect-[4/3] object-cover" />
              {face.specimen && <figcaption className="label !text-[0.58rem] text-[#a9a28a] mt-1.5">{t.specimen}</figcaption>}
            </figure>
          )}
          <div className="min-w-0">
            <p className="label text-glow/80">{facts.join(" · ")}</p>
            <h1 className="font-display text-[clamp(2.2rem,5vw,3.8rem)] leading-none mt-2 text-[#efe9d6]">{name}</h1>
            {name !== sci && <p className="latin text-xl mt-2 text-[#c9c2a8]">{sci}</p>}
            <p className="mt-3 text-sm">
              <Link href={L(sheet ? `/species/${sheet.slug}` : `/name/${encodeURIComponent(sci.replace(/ /g, "_"))}`)} className="text-glow hover:underline underline-offset-4">
                {t.openSheet}
              </Link>
            </p>
          </div>
        </div>
        {!m && <p className="mt-4 text-sm text-[#a9a28a]">{t.notListed}</p>}

        <div className="mt-10">
          <MigrationView sci={sci} gbifKey={m?.gbif ?? null} trackFile={tr?.slug ?? null} />
        </div>

        <div className="mt-12 pt-6 border-t border-[#e8e2cf22] grid md:grid-cols-2 gap-10 text-sm text-[#c9c2a8]">
          {m && m.src.length > 0 && (
            <div>
              <p className="label text-glow/80">{t.listedBy}</p>
              <ul className="mt-3 space-y-3">
                {m.src.map((k) => {
                  const s = SOURCES[k];
                  if (!s) return null;
                  return (
                    <li key={k}>
                      {s.citation || s.title}{" "}
                      {s.url && (
                        <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-glow break-all">
                          {s.url.replace(/^https?:\/\//, "")}
                        </a>
                      )}{" "}
                      {s.licence && <span className="block text-xs text-[#8f8973] mt-0.5">{s.licence}</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div>
            <p className="label text-glow/80">{t.monthlyData}</p>
            <p className="mt-3">
              {t.monthlyCredit}{" "}
              {m?.gbif && (
                <a href={`https://www.gbif.org/species/${m.gbif}`} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-glow">
                  gbif.org/species/{m.gbif}
                </a>
              )}
            </p>
            {face && (
              <p className="mt-4 text-xs text-[#8f8973]">
                {face.link ? (
                  <a href={face.link} target="_blank" rel="noreferrer" className="hover:text-glow underline underline-offset-4">
                    {face.attribution}
                  </a>
                ) : (
                  face.attribution
                )}
              </p>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
