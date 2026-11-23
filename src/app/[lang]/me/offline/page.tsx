import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import OfflineDesk from "@/components/me/OfflineDesk";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).near.offline;
  return { title: t.title, robots: { index: false } };
}

export default function Page() {
  return <OfflineDesk />;
}
