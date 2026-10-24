import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import Journal from "@/components/me/Journal";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).me;
  return { title: t.journal.title, robots: { index: false } };
}

export default function Page() {
  return <Journal />;
}
