import type { Metadata } from "next";
import { asLang } from "@/i18n/config";
import { dict } from "@/i18n/dict";
import { GRADE_IDS, gradeById } from "@/lib/school";
import framework from "../../../../../data/school/framework.json";
import Portal from "@/components/school/Portal";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict(asLang((await params).lang)).school.portal;
  return { title: t.title, description: t.metaDesc, robots: { index: false } };
}

export default function Page() {
  // every year can have a class, whether or not its lessons are written yet
  const grades = GRADE_IDS.map((id) => ({
    id,
    label: framework.grades.find((g) => g.id === id)!.label,
    lessons: gradeById(id)?.units.reduce((n, u) => n + u.lessons.length, 0) ?? 0,
  }));
  return <Portal grades={grades} />;
}
