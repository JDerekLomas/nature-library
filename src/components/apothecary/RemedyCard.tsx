/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import type { Remedy, Evidence } from "@/lib/apothecary";
import { EvidenceBadge } from "./Bits";

/** A remedy as a jar label: photo, names, and how strong the evidence is (overall, or for one condition). */
export default function RemedyCard({ r, href, evidence, evidenceLabel, note }: { r: Remedy; href: string; evidence: Evidence; evidenceLabel: string; note?: string }) {
  return (
    <Link href={href} className="group block bg-card border rule hover:border-ink transition-colors">
      <div className="aspect-[4/3] bg-paper-3 overflow-hidden">
        {r.img && <img src={r.img} alt={r.common} loading="lazy" decoding="async" className="w-full h-full object-cover saturate-[.85] group-hover:saturate-100 group-hover:scale-[1.03] transition duration-500" />}
      </div>
      <div className="p-3">
        <p className="leading-tight group-hover:text-moss">{r.common}</p>
        <p className="latin text-sm text-ink-2 leading-tight">{r.scientific}</p>
        <div className="mt-2">
          <EvidenceBadge e={evidence} label={evidenceLabel} />
        </div>
        {note && <p className="text-[0.82rem] text-ink-2 leading-snug mt-2 line-clamp-3">{note}</p>}
      </div>
    </Link>
  );
}
