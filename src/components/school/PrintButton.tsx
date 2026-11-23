"use client";

/** Prints the lesson plan: the page's print styles drop the site's header, footer and live panels. */
export default function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" className="btn w-full" onClick={() => window.print()}>
      {label}
    </button>
  );
}
