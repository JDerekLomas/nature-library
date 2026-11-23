"use client";

import Link from "next/link";
import { useLang } from "@/i18n/LangProvider";
import { STUDY_KEY as KEY } from "@/lib/study";

// "Study view": what a class sees when it comes to the Apothecary from a lesson. How a remedy is prepared, and in
// what amount, is left out, so a student never holds a plant's identity, its dose and an evidence grade on one page.
// The view lasts for the browser tab (sessionStorage), and is switched on before the page paints by the small script
// in the layout, which sets data-study on <html>; the styles in globals.css do the hiding. It is a classroom courtesy,
// not a lock: the full entry is one click away.
const TEXT = {
  en: { on: "Study view for classes: how this remedy is prepared, and in what amount, is not shown. An evidence grade describes what studies found; it is not advice to use a remedy.", off: "Leave study view" },
  es: { on: "Vista de estudio para clases: no se muestra cómo se prepara este remedio ni en qué cantidad. Un grado de evidencia describe lo que hallaron los estudios; no es un consejo para usar un remedio.", off: "Salir de la vista de estudio" },
};

function set(on: boolean) {
  try {
    if (on) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {}
  if (on) document.documentElement.dataset.study = "1";
  else delete document.documentElement.dataset.study;
}

/** Wraps the part of a remedy page that says how to prepare it: hidden in study view, with the reason given. */
export function StudyGate({ children }: { children: React.ReactNode }) {
  const t = TEXT[useLang()];
  return (
    <>
      <div className="study-hide">{children}</div>
      <div className="study-note border-l-2 border-ochre pl-4 py-1 my-8 text-sm text-ink-2 max-w-[70ch]">
        <p className="leading-relaxed">{t.on}</p>
        <button type="button" className="underline mt-2" onClick={() => set(false)}>
          {t.off}
        </button>
      </div>
    </>
  );
}

/** A lesson's link into the library. Links to the Apothecary open it in study view. */
export function LessonLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const toApothecary = /\/apothecary(\/|$|\?)/.test(href);
  return (
    <Link href={toApothecary ? `${href}${href.includes("?") ? "&" : "?"}study=1` : href} className={className} onClick={() => toApothecary && set(true)}>
      {children}
    </Link>
  );
}
