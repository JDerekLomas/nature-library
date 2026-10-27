import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import MyMap from "@/components/me/MyMap";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).me;
  return { title: t.map.title, robots: { index: false } };
}

export default function Page() {
  return <MyMap />;
}
