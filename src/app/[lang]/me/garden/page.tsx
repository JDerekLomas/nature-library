import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { CODEX, codexIn } from "@/lib/codex";
import { toCard } from "@/lib/cards";
import Garden, { type GrowablePlant } from "@/components/me/Garden";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).me;
  return { title: t.garden.title, robots: { index: false } };
}

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const lang = asLang((await params).lang);
  const local = new Map(codexIn(lang).map((e) => [e.slug, e]));
  // every plant or fungus in the codex with growing instructions
  const plants: GrowablePlant[] = CODEX.filter((e) => e.grow && (e.kingdom === "Plantae" || e.kingdom === "Fungi")).map((e) => {
    const l = local.get(e.slug) ?? e;
    return {
      slug: e.slug, common: l.common, sci: e.scientific, img: toCard(e).img, zones: e.grow?.zones, inatId: e.inatId,
      medicinal: !!e.medicinal, edible: e.edibility === "edible",
    };
  });
  return <Garden plants={plants} />;
}
