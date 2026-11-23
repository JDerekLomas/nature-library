import fs from "node:fs";
import path from "node:path";
import Link from "next/link";
import type { Metadata } from "next";
import { asLang, lp } from "@/i18n/config";
import { dict } from "@/i18n/dict";

// The research checks the lessons went through before publication, shown in full: what was checked, against which
// sources, and every change that was made. The records are the reviewers' own files in data/school/reviews.
const DIR = path.join(process.cwd(), "data/school/reviews");
const ORDER = ["summary.md", "science-k-5.md", "science-6-12.md", "standards.md", "safety.md"];

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.review;
  return { title: t.title, description: t.metaDesc };
}

/** Plain text with its web addresses made into links (the records cite a source for every claim). */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)\]>"']+[^\s)\]>"'.,;:])/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" className="link-ink text-moss break-all text-[0.9em]">
            {new URL(p).hostname.replace(/^www\./, "")}
          </a>
        ) : (
          <span key={i}>{p.replace(/\*\*|`/g, "")}</span>
        )
      )}
    </>
  );
}

function Record({ file }: { file: string }) {
  const lines = fs.readFileSync(path.join(DIR, file), "utf8").split("\n");
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  const flush = () => {
    if (!list.length) return;
    const items = list;
    list = [];
    out.push(
      <ul key={`l${out.length}`} className="mt-3 grid gap-2.5 text-[0.95rem] leading-relaxed">
        {items.map((x, i) => (
          <li key={i} className="pl-4 border-l rule">
            <Linked text={x} />
          </li>
        ))}
      </ul>
    );
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*[-*]\s+/.test(line)) {
      list.push(line.replace(/^\s*[-*]\s+/, ""));
      continue;
    }
    // a wrapped continuation of a list item
    if (list.length && /^\s{2,}\S/.test(raw)) {
      list[list.length - 1] += ` ${line.trim()}`;
      continue;
    }
    flush();
    if (!line.trim() || /^\|?\s*:?-{3,}/.test(line)) continue;
    if (line.startsWith("# ")) out.push(<h2 key={out.length} className="font-display text-3xl border-b border-ink pb-2">{line.slice(2)}</h2>);
    else if (/^#{2,4}\s/.test(line)) out.push(<h3 key={out.length} className="label text-ink-2 mt-8 border-b rule pb-2">{line.replace(/^#+\s/, "")}</h3>);
    else if (line.startsWith("|")) out.push(<p key={out.length} className="mt-2 text-[0.95rem] leading-relaxed pl-4 border-l rule"><Linked text={line.split("|").map((c) => c.trim()).filter(Boolean).join(" · ")} /></p>);
    else out.push(<p key={out.length} className="mt-3 leading-relaxed text-ink-2 max-w-[75ch]"><Linked text={line} /></p>);
  }
  flush();
  return <section className="mt-14">{out}</section>;
}

export default async function Review({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const T = dict(lang).school;
  const t = T.review;
  const files = fs.existsSync(DIR) ? ORDER.filter((f) => fs.existsSync(path.join(DIR, f))) : [];
  return (
    <div className="mx-auto max-w-[900px] px-4 sm:px-6 pt-10">
      <p className="label text-ink-2">
        <Link href={lp(lang, "/school")} className="hover:text-moss">
          {T.short}
        </Link>
      </p>
      <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none mt-2">{t.title}</h1>
      <p className="mt-5 text-lg text-ink-2 leading-relaxed max-w-[66ch]">{t.lede}</p>
      <ol className="mt-6 grid gap-2 list-decimal pl-5 leading-relaxed">
        {t.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {t.english && <p className="mt-4 text-sm text-ochre">{t.english}</p>}
      {files.length === 0 ? <p className="mt-10 text-ink-2">{t.none}</p> : files.map((f) => <Record key={f} file={f} />)}
    </div>
  );
}
