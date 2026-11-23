import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import JoinClass from "@/components/school/JoinClass";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.join;
  return { title: t.title, description: t.metaDesc, robots: { index: false } };
}

export default function Page() {
  return <JoinClass />;
}
