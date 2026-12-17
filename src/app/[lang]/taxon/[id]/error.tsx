"use client";

// The server could not reach iNaturalist for this page. Before telling the reader so, ask iNaturalist from
// their own browser and lay the page out there (components/TaxonLive.tsx). Only if that fails too does the
// library's usual "a source did not answer" page appear.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import TaxonLive from "@/components/TaxonLive";
import RoomError from "../../error";

export default function TaxonError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const id = Number(useParams<{ id: string }>().id);
  const [failed, setFailed] = useState(!Number.isFinite(id));
  useEffect(() => console.warn("taxon page: server could not reach iNaturalist, asking from the browser", error), [error]);
  if (failed) return <RoomError error={error} reset={reset} />;
  return <TaxonLive id={id} onFail={() => setFailed(true)} />;
}
