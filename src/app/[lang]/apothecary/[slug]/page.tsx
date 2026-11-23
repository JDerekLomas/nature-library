/* eslint-disable @next/next/no-img-element */
import { StudyGate } from "@/components/school/StudyView";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp, LOCALE } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { EVIDENCE_ORDER, REMEDIES, getCondition, getRemedy, slugTradition, traditionFamily } from "@/lib/apothecary";
import { EvidenceBadge, SafetyStamp } from "@/components/apothecary/Bits";
import SeenIt from "@/components/me/SeenIt";
import AddToGarden from "@/components/me/AddToGarden";
import SaveButton from "@/components/me/SaveButton";

import Track from "@/components/me/Track";
import { groupOfEntry } from "@/lib/me/naturalist";

export function generateStaticParams() {
  return REMEDIES.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string; slug: string }> }): Promise<Metadata> {
  const r = getRemedy((await params).slug);
  return r ? { title: `${r.common} (${r.scientific})`, description: r.summary } : {};
}

export default async function RemedyPage({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang: l, slug } = await params;
  const lang = asLang(l);
  const T = dict(lang);
  const t = T.apothecary;
  const R = t.r;
  const r = getRemedy(slug);
  if (!r) notFound();
  const L = (p: string) => lp(lang, p);
  const cname = (id: string) => t.conditionName(id, getCondition(id)?.name ?? id);
  const uses = [...r.uses].sort((a, b) => EVIDENCE_ORDER.indexOf(a.evidence) - EVIDENCE_ORDER.indexOf(b.evidence));
  const s = r.safety;
  const danger = s.rating === "toxic" || s.rating === "significant risk";
  const reg = r.regulatory;
  const sup = (ix?: number[]) =>
    ix?.length ? (
      <sup className="font-mono text-[0.6rem] text-ink-2 ml-0.5">
        {ix.map((k, i) => (
          <a key={k} href={`#src-${k}`} className="hover:text-moss">
            {i > 0 && ","}
            {k + 1}
          </a>
        ))}
      </sup>
    ) : null;

  return (
    <article className="mx-auto max-w-[1320px] px-4 sm:px-6 pt-8">
      <Track kind="apothecary" id={r.slug} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 label text-ink-2 border-b border-ink pb-2">
        <Link href={L("/apothecary")} className="text-ink hover:text-moss">
          {R.back}
        </Link>
        <span>{r.family}</span>
        <span>{r.partsUsed.join(", ")}</span>
        {r.checked && <span className="ml-auto">{R.checked(new Date(r.checked).toLocaleDateString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }))}</span>}
      </div>

      {danger && (
        <div role="alert" className="mt-4 border-2 border-stamp bg-stamp/[0.07] px-4 py-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <SafetyStamp rating={s.rating} label={t.rating[s.rating]} />
          {s.toxicity && <span className="text-[0.98rem] leading-snug">{s.toxicity}</span>}
          <span className="text-xs text-ink-2 w-full">{R.emergency}</span>
        </div>
      )}
      {lang !== "en" && t.englishOnly && <p className="mt-4 text-sm border-l-2 border-ochre pl-3 text-ink-2">{t.englishOnly}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-10 lg:gap-16 mt-8">
        <aside className="lg:sticky lg:top-24 self-start grid gap-6">
          {r.img && (
            <figure className="mount">
              <img src={r.img} alt={r.common} className="w-full aspect-[4/5] object-cover" />
              {r.imgCredit && <figcaption className="text-[0.65rem] text-ink-2 mt-2 leading-snug">{r.imgCredit}</figcaption>}
            </figure>
          )}
          <div className="specimen-label p-4 text-sm grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="label text-ink-2">{R.evidence}</span>
              <EvidenceBadge e={r.evidence} label={t.evidence[r.evidence]} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="label text-ink-2">{R.safety}</span>
              <SafetyStamp rating={s.rating} label={t.rating[s.rating]} />
            </div>
            {s.pregnancy && (
              <div className="flex items-center justify-between gap-3">
                <span className="label text-ink-2">{R.pregnancy}</span>
                <span className={s.pregnancy === "avoid" || s.pregnancy === "contraindicated" ? "text-stamp" : ""}>{t.preg[s.pregnancy] ?? s.pregnancy}</span>
              </div>
            )}
            {r.actions && r.actions.length > 0 && (
              <div className="border-t rule pt-3">
                <p className="label text-ink-2 mb-1">{R.actions}</p>
                <p className="leading-snug">{r.actions.join(" · ")}</p>
              </div>
            )}
          </div>
          {reg && (
            <div className="border rule p-4 text-sm">
              <p className="label text-ink-2 mb-2">{R.regulatory}</p>
              <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 gap-x-3">
                {reg.ema && reg.ema !== "none" && (<><dt>{R.ema}</dt><dd className="text-moss text-right">{R.emaVal[reg.ema] ?? reg.ema}</dd></>)}
                {reg.commissionE && reg.commissionE !== "none" && (<><dt>{R.commissionE}</dt><dd className="text-right">{R.ceVal[reg.commissionE] ?? reg.commissionE}</dd></>)}
                {reg.who && (<><dt>{R.who}</dt><dd className="text-right">{R.yes}</dd></>)}
                {reg.pharmacopoeia && reg.pharmacopoeia.length > 0 && (<><dt>{R.pharmacopoeia}</dt><dd className="text-right">{reg.pharmacopoeia.join(", ")}</dd></>)}
              </dl>
              {reg.drug && <p className="mt-3 border-t rule pt-2"><span className="label text-ink-2 block mb-0.5">{R.drug}</span>{reg.drug}</p>}
              {reg.notes && <p className="mt-2 text-ink-2 leading-snug">{reg.notes}</p>}
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <header>
            <h1 className="font-display text-[clamp(2.6rem,6vw,5rem)] leading-[0.95] tracking-tight">{r.common}</h1>
            <p className="latin text-2xl mt-2 text-moss">{r.scientific}</p>
            {r.otherNames && r.otherNames.length > 0 && (
              <p className="mt-4 text-ink-2 leading-relaxed">
                <span className="label mr-2">{R.alsoCalled}</span>
                {r.otherNames.join(" · ")}
              </p>
            )}
            {r.synonyms && r.synonyms.length > 0 && (
              <p className="mt-1 text-ink-2 text-sm">
                <span className="label mr-2">{R.synonyms}</span>
                <span className="latin">{r.synonyms.join(", ")}</span>
              </p>
            )}
            <p className="drop-cap mt-7 text-[1.2rem] leading-[1.65] max-w-[68ch]">{r.summary}</p>
            <div className="mt-6 flex flex-wrap gap-4 items-center">
              <SeenIt taxon={{ inat_id: r.inatId ?? null, sci: r.scientific, common: r.common, slug: r.inCodex ? r.slug : null, grp: groupOfEntry(r.kingdom), img: r.img ?? null }}>
                <SaveButton item={{ kind: "remedy", ref: r.slug, title: r.common, sci: r.scientific, img: r.img ?? null, href: `/apothecary/${r.slug}` }} />
                {r.kingdom === "Plantae" && <AddToGarden plant={{ slug: r.slug, sci: r.scientific, common: r.common, img: r.img, inatId: r.inatId }} />}
              </SeenIt>
            </div>
            {r.inCodex && (
              <Link href={L(`/species/${r.slug}`)} className="link-ink text-sm mt-4 inline-block">
                {R.sheet}
              </Link>
            )}
          </header>

          {uses.length > 0 && (
          <Sec title={R.usedFor}>
            <ul className="border-t rule">
              {uses.map((u, i) => (
                <li key={i} className="grid sm:grid-cols-[220px_1fr] gap-x-6 gap-y-1 py-4 border-b rule">
                  <div>
                    <Link href={L(`/apothecary/condition/${u.condition}`)} className="font-display text-xl leading-tight hover:text-moss">
                      {cname(u.condition)}
                    </Link>
                    <div className="mt-1.5">
                      <EvidenceBadge e={u.evidence} label={t.evidenceShort[u.evidence]} />
                    </div>
                  </div>
                  <p className="leading-relaxed">
                    {u.summary}
                    {sup(u.sources)}
                  </p>
                </li>
              ))}
            </ul>
          </Sec>
          )}

          {r.preparations && r.preparations.length > 0 && (
            <StudyGate>
            <Sec title={R.preparations}>
              <div className="grid sm:grid-cols-2 gap-4">
                {r.preparations.map((p, i) => (
                  <div key={i} className="bg-card border rule p-4">
                    <p className="label text-moss">{p.form}</p>
                    <p className="mt-2 leading-relaxed">{p.how}</p>
                    {p.amount && <p className="mt-2 text-sm text-ink-2 border-l-2 border-ochre pl-3">{p.amount}</p>}
                    {p.for && p.for.length > 0 && <p className="mt-2 text-xs text-ink-2">{p.for.map(cname).join(" · ")}</p>}
                  </div>
                ))}
              </div>
              <p className="text-xs text-ink-2 mt-3">{R.amountNote}</p>
            </Sec>
            </StudyGate>
          )}

          <Sec title={R.safety}>
            <div className="grid gap-5">
              <dl className="grid sm:grid-cols-3 gap-4">
                {(["pregnancy", "breastfeeding"] as const).map((k) =>
                  s[k] ? (
                    <div key={k} className="border rule p-3">
                      <dt className="label text-ink-2">{R[k]}</dt>
                      <dd className={`mt-1 ${s[k] === "avoid" || s[k] === "contraindicated" ? "text-stamp" : ""}`}>{t.preg[s[k]!] ?? s[k]}</dd>
                    </div>
                  ) : null
                )}
                {s.children && (
                  <div className="border rule p-3">
                    <dt className="label text-ink-2">{R.children}</dt>
                    <dd className="mt-1 text-sm leading-snug">{s.children}</dd>
                  </div>
                )}
              </dl>
              {s.interactions && s.interactions.length > 0 && (
                <div>
                  <h3 className="label text-ink-2 mb-2">{R.interactions}</h3>
                  <ul className="border-t rule">
                    {s.interactions.map((x, i) => (
                      <li key={i} className="grid grid-cols-[1fr] sm:grid-cols-[200px_90px_1fr] gap-x-4 py-2.5 border-b rule">
                        <span>{x.with}</span>
                        <span className={`label !text-[0.6rem] ${x.severity === "major" ? "text-stamp" : x.severity === "moderate" ? "text-rust" : "text-ochre"}`}>{t.severity[x.severity]}</span>
                        <span className="text-[0.95rem] leading-snug text-ink-2">{x.effect}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={L("/apothecary/interactions")} className="link-ink text-sm mt-2 inline-block">
                    {t.interactions} →
                  </Link>
                </div>
              )}
              {s.contraindications && s.contraindications.length > 0 && <List title={R.contraindications} items={s.contraindications} />}
              {s.sideEffects && s.sideEffects.length > 0 && <List title={R.sideEffects} items={s.sideEffects} />}
              {s.toxicity && !danger && <Para title={R.toxicity} text={s.toxicity} />}
              {s.lookalikes && <Para title={R.lookalikes} text={s.lookalikes} />}
            </div>
          </Sec>

          {r.traditions && r.traditions.length > 0 && (
            <Sec title={R.traditions}>
              <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-6">
                {r.traditions.map((x, i) => {
                  const fam = traditionFamily(x.tradition)[0];
                  return (
                    <li key={i} className="border-t border-ink pt-3">
                      {fam ? (
                        <Link href={L(`/apothecary/tradition/${slugTradition(fam)}`)} className="label text-ink-2 hover:text-moss">
                          {x.tradition}
                        </Link>
                      ) : (
                        <p className="label text-ink-2">{x.tradition}</p>
                      )}
                      {x.name && <p className="font-display text-2xl mt-1">{x.name}</p>}
                      <p className="mt-1 leading-relaxed">{x.uses}</p>
                      {x.text && <p className="text-sm text-ink-2 italic mt-1">{x.text}</p>}
                    </li>
                  );
                })}
              </ul>
            </Sec>
          )}

          {r.compounds && r.compounds.length > 0 && (
            <Sec title={R.compounds}>
              <dl className="grid sm:grid-cols-[200px_1fr] gap-x-6 gap-y-2">
                {r.compounds.map((c) => (
                  <div key={c.name} className="contents">
                    <dt className="font-mono text-sm">{c.name}</dt>
                    <dd className="text-ink-2 text-[0.95rem] leading-snug">{c.note}</dd>
                  </div>
                ))}
              </dl>
            </Sec>
          )}

          {r.history && (
            <Sec title={R.history}>
              <p className="leading-relaxed max-w-[68ch]">{r.history}</p>
              {r.gerard && (
                <Link href={L(`/herball/${r.gerard}`)} className="link-ink text-sm mt-3 inline-block">
                  {R.gerard}
                </Link>
              )}
            </Sec>
          )}

          <Sec title={R.sources}>
            <ol className="text-sm grid gap-1.5">
              {r.sources.map((src, i) => (
                <li key={i} id={`src-${i}`} className="grid grid-cols-[1.6rem_1fr] scroll-mt-28">
                  <span className="font-mono text-ink-2">{i + 1}.</span>
                  <a href={src.url} target="_blank" rel="noreferrer" className="hover:text-moss break-words">
                    {src.title}
                  </a>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-xs text-ink-2 border-t rule pt-3">{t.notAdvice}</p>
          </Sec>
        </div>
      </div>
    </article>
  );
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-14">
      <h2 className="font-display text-3xl border-b-[3px] border-double border-ink pb-2 mb-5">{title}</h2>
      {children}
    </section>
  );
}
function List({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="label text-ink-2 mb-1.5">{title}</h3>
      <ul className="list-disc pl-5 space-y-1 leading-snug">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
function Para({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="label text-ink-2 mb-1.5">{title}</h3>
      <p className="leading-relaxed">{text}</p>
    </div>
  );
}
