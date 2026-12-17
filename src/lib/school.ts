// The Nature Library School: the curriculum, read from data/school.built.json (made by scripts/build-school.mjs).
import built from "../../data/school.built.json";
import type { NearGroup } from "@/lib/near";

export interface SchoolStep { title: string; minutes: number; text: string }
export interface SchoolLink { href: string; label: string; why: string }
export interface Lesson {
  slug: string; title: string; minutes: number; setting: "outdoors" | "indoors" | "both"; when: string; strand: string;
  objective: string; vocabulary: string[]; materials: string[]; prep?: string; steps: SchoolStep[]; method: string;
  near: NearGroup[]; library: SchoolLink[]; record: string; check: string[]; extend?: string; adapt: string;
  safety: string[]; standards: { ngss?: string[] };
}
export interface Unit { id: string; title: string; question: string; weeks: number; summary: string; lessons: Lesson[] }
export interface Grade {
  id: string; label: string; ages: string; theme: string; focus: string; band: string; overview: string;
  outcomes: string[]; routines: { method: string; how: string }[]; units: Unit[];
}
export interface Method {
  id: string; title: string; from: number; minutes: number; summary: string; kit: string[]; steps: string[];
  record: string; library: SchoolLink[]; safety: string[];
}
export interface Band { id: string; title: string; grades: string[]; ages: string; blurb: string; observe: string }
export interface Strand { id: string; title: string; blurb: string }

const data = built as unknown as { strands: Strand[]; bands: Band[]; methods: Method[]; grades: Grade[] };

export const STRANDS = data.strands;
export const BANDS = data.bands;
export const METHODS = data.methods;
export const GRADES = data.grades;
export const GRADE_IDS = ["k", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

export const gradeById = (id: string) => GRADES.find((g) => g.id === id);
export const methodById = (id: string) => METHODS.find((m) => m.id === id);
export const strandById = (id: string) => STRANDS.find((s) => s.id === id);
export const bandOf = (g: Grade) => BANDS.find((b) => b.id === g.band)!;

export interface LessonAt { lesson: Lesson; unit: Unit; grade: Grade; n: number; prev?: Lesson; next?: Lesson }
const INDEX = new Map<string, LessonAt>();
for (const grade of GRADES) {
  const flat = grade.units.flatMap((unit) => unit.lessons.map((lesson) => ({ lesson, unit })));
  flat.forEach(({ lesson, unit }, i) => INDEX.set(lesson.slug, { lesson, unit, grade, n: i + 1, prev: flat[i - 1]?.lesson, next: flat[i + 1]?.lesson }));
}
export const lessonBySlug = (slug: string) => INDEX.get(slug);
export const ALL_LESSONS = [...INDEX.values()];
export const LESSON_COUNT = INDEX.size;

// Lessons whose library links open a codex sheet, by that sheet's slug, youngest year first.
const BY_SPECIES = new Map<string, LessonAt[]>();
for (const x of INDEX.values())
  for (const k of x.lesson.library ?? []) {
    const slug = /^\/species\/([a-z0-9-]+)/.exec(k.href)?.[1];
    if (!slug) continue;
    const had = BY_SPECIES.get(slug) ?? [];
    if (!had.includes(x)) BY_SPECIES.set(slug, [...had, x]);
  }
export const lessonsFor = (slug: string) => BY_SPECIES.get(slug) ?? [];

/** What the portal needs to list a grade's lessons, without shipping every lesson plan to the browser. */
export interface GradeOutline { id: string; label: string; theme: string; units: { id: string; title: string; lessons: { slug: string; title: string; minutes: number; setting: string }[] }[] }
export const outlineOf = (g: Grade): GradeOutline => ({
  id: g.id, label: g.label, theme: g.theme,
  units: g.units.map((u) => ({ id: u.id, title: u.title, lessons: u.lessons.map((l) => ({ slug: l.slug, title: l.title, minutes: l.minutes, setting: l.setting })) })),
});
export const OUTLINES: GradeOutline[] = GRADES.map(outlineOf);
