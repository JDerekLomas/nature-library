import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";

export const metadata: Metadata = { robots: { index: false } };

// Shown by the service worker when a page that was never opened on this device is asked for with no signal.
export default async function Offline({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const t = dict(lang).near.offline;
  return (
    <div className="mx-auto max-w-[720px] px-4 sm:px-6 pt-20 pb-10">
      <p className="label text-ink-2">{dict(lang).me.tabs.offline}</p>
      <h1 className="font-display text-[clamp(2.2rem,5vw,3.6rem)] leading-tight mt-2">{t.pageTitle}</h1>
      <p className="mt-4 text-lg text-ink-2 leading-relaxed">{t.pageLede}</p>
      <p className="mt-8 flex flex-wrap gap-4">
        {/* plain links: with no signal a full load from the saved copy is the dependable path */}
        <a href={lp(lang, "/me")} className="btn btn-solid">
          {t.pageGo}
        </a>
        <a href={lp(lang, "/me/offline")} className="btn">
          {t.pagePacks}
        </a>
      </p>
      <h2 className="label text-ink-2 mt-12 border-b rule pb-2">{t.worksTitle}</h2>
      <ul className="mt-3 grid gap-2 text-ink-2 list-disc pl-5">
        {t.works.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <p className="mt-8">
        <Link href={lp(lang, "/")} className="link-ink">
          {dict(lang).common.siteName}
        </Link>
      </p>
    </div>
  );
}
