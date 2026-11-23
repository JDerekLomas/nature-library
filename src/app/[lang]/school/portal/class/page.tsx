import { Suspense } from "react";
import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { OUTLINES } from "@/lib/school";
import ClassDesk from "@/components/school/ClassDesk";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.portal;
  return { title: t.classes, robots: { index: false } };
}

export default function Page() {
  return (
    <Suspense>
      <ClassDesk outlines={OUTLINES} />
    </Suspense>
  );
}
