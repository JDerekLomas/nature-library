import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import Dives from "@/components/me/Dives";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).me;
  return { title: t.dives.title, robots: { index: false } };
}

export default function Page() {
  return <Dives />;
}
