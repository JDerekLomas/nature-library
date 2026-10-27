"use client";

import { useEffect, useState } from "react";
import { sb } from "./supabase";
import { journalChanged, useUser } from "./session";

export interface SavedItem {
  id: string;
  kind: "remedy" | "species";
  ref: string;
  title: string;
  sci: string | null;
  img: string | null;
  href: string;
  note: string | null;
  created_at: string;
}

export type SaveInput = Omit<SavedItem, "id" | "note" | "created_at">;

/** Whether this item is in the reader's saved list, and a toggle for it. */
export function useSaved(item: SaveInput) {
  const user = useUser();
  const [saved, setSaved] = useState<boolean | null>(null);
  useEffect(() => {
    if (!user) return setSaved(null);
    sb()
      .from("saved")
      .select("id", { count: "exact", head: true })
      .eq("kind", item.kind)
      .eq("ref", item.ref)
      .then(({ count }) => setSaved(!!count));
  }, [user, item.kind, item.ref]);
  const toggle = async () => {
    if (!user) return;
    if (saved) {
      setSaved(false);
      await sb().from("saved").delete().eq("kind", item.kind).eq("ref", item.ref);
    } else {
      setSaved(true);
      await sb().from("saved").upsert(item, { onConflict: "user_id,kind,ref", ignoreDuplicates: true });
    }
    journalChanged();
  };
  return { user, saved, toggle };
}

export async function listSaved() {
  const { data } = await sb().from("saved").select("*").order("created_at", { ascending: false });
  return (data ?? []) as SavedItem[];
}

export async function updateNote(id: string, note: string) {
  await sb().from("saved").update({ note: note || null }).eq("id", id);
}

export async function removeSaved(id: string) {
  await sb().from("saved").delete().eq("id", id);
  journalChanged();
}
