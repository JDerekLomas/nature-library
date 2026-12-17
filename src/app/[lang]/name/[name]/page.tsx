// A door by scientific name: /name/Thunnus_albacares.
// Lists that come from outside the library (ocean surveys, the register of migrants, a class's own list) know a
// species only by its name. This page finds the best sheet the library has for that name and sends the reader
// there: the hand-written codex first, then the catalogue page (which itself hands over to the open stacks when
// iNaturalist knows the species), then the current Catalogue of Life, and at last the search page. It never
// answers a real name with an error: when a catalogue is slow or down, the reader goes to the search page.
//
// The page itself is not kept: a door chosen during an outage would otherwise stay wrong. The catalogues' own
// answers are kept (see gbifMatch), so a name already looked up resolves at once.
import { notFound, redirect } from "next/navigation";
import { getBySci } from "@/lib/codex";
import { gbifMatch } from "@/lib/gbif";
import { colSearch } from "@/lib/col";
import { asLang, lp } from "@/i18n/config";

export const dynamic = "force-dynamic";

/** Give a catalogue this long, then go on without it. */
const within = <T,>(ms: number, p: Promise<T>): Promise<T | null> => Promise.race([p.catch(() => null), new Promise<null>((res) => setTimeout(() => res(null), ms))]);

export default async function NamePage({ params }: { params: Promise<{ lang: string; name: string }> }) {
  const pr = await params;
  const lang = asLang(pr.lang);
  let raw = pr.name;
  try {
    raw = decodeURIComponent(raw);
  } catch {}
  const name = raw.replace(/_/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (name.length < 2) notFound();
  const sheet = getBySci(name);
  if (sheet) redirect(lp(lang, `/species/${sheet.slug}`));
  const key = await within(6000, gbifMatch(name));
  if (key) redirect(lp(lang, `/gbif/${key}`));
  const col = ((await within(6000, colSearch(name, 5))) ?? []).find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (col) redirect(lp(lang, `/col/${encodeURIComponent(col.acceptedId ?? col.id)}`));
  redirect(lp(lang, `/search?q=${encodeURIComponent(name)}`));
}
