/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { REMEDIES, TRADITION_FAMILIES, slugTradition, traditionFamily } from "@/lib/apothecary";

export function generateStaticParams() {
  return TRADITION_FAMILIES.map((f) => ({ t: slugTradition(f) }));
}

const famOf = (s: string) => TRADITION_FAMILIES.find((f) => slugTradition(f) === s);

export async function generateMetadata({ params }: { params: Promise<{ lang: string; t: string }> }): Promise<Metadata> {
  const { lang, t } = await params;
  return { title: `${famOf(t) ?? t} · ${dict(asLang(lang)).apothecary.title}` };
}

export default async function TraditionPage({ params }: { params: Promise<{ lang: string; t: string }> }) {
  const { lang: l, t: slug } = await params;
  const lang = asLang(l);
  const t = dict(lang).apothecary;
  const fam = famOf(slug);
  if (!fam) notFound();
  const L = (p: string) => lp(lang, p);
  const rows = REMEDIES.flatMap((r) => (r.traditions ?? []).filter((x) => traditionFamily(x.tradition).includes(fam)).map((x) => ({ r, x }))).sort((a, b) =>
    (a.x.name ?? a.r.common).localeCompare(b.x.name ?? b.r.common)
  );
  return (
    <div className="mx-auto max-w-[1100px] px-4 sm:px-6 pt-10">
      <Link href={L("/apothecary")} className="label text-ink-2 hover:text-moss">{t.r.back}</Link>
      <h1 className="font-display text-[clamp(2.6rem,6vw,4.8rem)] leading-[0.95] mt-3">{fam}</h1>
      <p className="label text-ink-2 mt-3">{t.r.remediesFor(new Set(rows.map((x) => x.r.slug)).size)}</p>
      <ul className="mt-8 border-t rule">
        {rows.map(({ r, x }, i) => (
          <li key={i} className="grid grid-cols-[64px_1fr] sm:grid-cols-[64px_240px_1fr] gap-x-5 gap-y-1 py-4 border-b rule">
            <span className="w-16 h-16 bg-paper-3 overflow-hidden row-span-2 sm:row-span-1">{r.img && <img src={r.img} alt="" loading="lazy" className="w-full h-full object-cover" />}</span>
            <Link href={L(`/apothecary/${r.slug}`)} className="group">
              <span className="font-display text-xl block group-hover:text-moss leading-tight">{x.name ?? r.common}</span>
              <span className="text-sm text-ink-2">{x.name && x.name !== r.common ? `${r.common} · ` : ""}<span className="latin">{r.scientific}</span></span>
            </Link>
            <p className="text-[0.95rem] leading-relaxed">
              {x.uses}
              {x.text && <span className="block text-sm italic text-ink-2 mt-1">{x.text}</span>}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
