"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLang, useT } from "@/i18n/LangProvider";
import { lp } from "@/i18n/config";
import { ACCOUNTS_ON, sb } from "@/lib/me/supabase";
import { useUser } from "@/lib/me/session";
import { addToGarden } from "@/lib/me/actions";

/** "Add to my garden" on a plant's page. */
export default function AddToGarden({ plant }: { plant: { slug: string; sci: string; common: string; img?: string; inatId?: number } }) {
  const lang = useLang();
  const t = useT().me.seenIt;
  const user = useUser();
  const [inGarden, setIn] = useState(false);
  useEffect(() => {
    if (!user) return;
    sb()
      .from("garden_plants")
      .select("id", { count: "exact", head: true })
      .eq("sci", plant.sci)
      .then(({ count }) => setIn(!!count));
  }, [user, plant.sci]);
  if (!ACCOUNTS_ON || !user) return null;
  return inGarden ? (
    <Link href={lp(lang, "/me/garden")} className="label text-moss hover:underline self-center">
      ❦ {t.inGarden}
    </Link>
  ) : (
    <button className="btn !text-sm" onClick={() => addToGarden(plant).then(() => setIn(true))}>
      ❦ {t.addGarden}
    </button>
  );
}
