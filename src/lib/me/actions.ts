"use client";

import { sb } from "./supabase";
import { journalChanged } from "./session";
import { findXp, XP, type Group } from "./naturalist";

export interface Taxon {
  inat_id: number | null;
  sci: string;
  common: string | null;
  slug?: string | null;
  grp: Group;
  img: string | null;
  observations: number | null;
  iucn: string | null;
}

export interface SightingIn {
  taxon: Taxon;
  seen_at?: string;
  place?: string | null;
  lat?: number | null;
  lon?: number | null;
  count?: number | null;
  notes?: string | null;
  photo_url?: string | null;
  source?: "journal" | "outing" | "dive" | "identify" | "garden";
  outing_id?: string | null;
  dive_id?: string | null;
}

export interface Reward {
  taxon: Taxon;
  isNew: boolean;
  xp: number;
}

/** Which of these taxa the reader has never recorded before. */
async function unseen(taxa: Taxon[]) {
  const ids = taxa.map((t) => t.inat_id).filter((x): x is number => x != null);
  const names = taxa.filter((t) => t.inat_id == null).map((t) => t.sci);
  const seen = new Set<string>();
  if (ids.length) {
    const { data } = await sb().from("sightings").select("inat_id").in("inat_id", ids);
    data?.forEach((r) => seen.add(`i${r.inat_id}`));
  }
  if (names.length) {
    const { data } = await sb().from("sightings").select("sci").is("inat_id", null).in("sci", names);
    data?.forEach((r) => seen.add(`s${r.sci.toLowerCase()}`));
  }
  return (t: Taxon) => !seen.has(t.inat_id != null ? `i${t.inat_id}` : `s${t.sci.toLowerCase()}`);
}

export async function addSightings(list: SightingIn[]): Promise<Reward[]> {
  if (!list.length) return [];
  const isNew = await unseen(list.map((l) => l.taxon));
  const rows = list.map(({ taxon, ...s }) => ({
    inat_id: taxon.inat_id,
    sci: taxon.sci,
    common: taxon.common,
    slug: taxon.slug ?? null,
    grp: taxon.grp,
    img: taxon.img,
    observations: taxon.observations,
    iucn: taxon.iucn,
    seen_at: s.seen_at ?? new Date().toISOString(),
    place: s.place || null,
    lat: s.lat ?? null,
    lon: s.lon ?? null,
    count: s.count || null,
    notes: s.notes || null,
    photo_url: s.photo_url ?? null,
    source: s.source ?? "journal",
    outing_id: s.outing_id ?? null,
    dive_id: s.dive_id ?? null,
  }));
  const { error } = await sb().from("sightings").insert(rows);
  if (error) throw error;
  journalChanged();
  // a species logged twice in one outing only counts as new once
  const counted = new Set<string>();
  return list.map(({ taxon }) => {
    const k = taxon.inat_id != null ? `i${taxon.inat_id}` : `s${taxon.sci.toLowerCase()}`;
    const fresh = isNew(taxon) && !counted.has(k);
    counted.add(k);
    return { taxon, isNew: fresh, xp: fresh ? findXp(taxon) : XP.repeat };
  });
}

export async function deleteSighting(id: string) {
  const { error } = await sb().from("sightings").delete().eq("id", id);
  if (error) throw error;
  journalChanged();
}

/** The reader's position, if they share it; rounded to ~100 m. */
export function locate(): Promise<{ lat: number; lon: number; place: string | null }> {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error("geo"));
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const lat = Math.round(p.coords.latitude * 1000) / 1000;
        const lon = Math.round(p.coords.longitude * 1000) / 1000;
        let place: string | null = null;
        try {
          const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}`);
          const j = await r.json();
          place = [j.locality || j.city, j.principalSubdivision, j.countryName].filter(Boolean).join(", ") || null;
        } catch {}
        res({ lat, lon, place });
      },
      rej,
      { timeout: 10000, enableHighAccuracy: true }
    );
  });
}

/** "2026-10-23T14:05" for a datetime-local input, in the reader's own time zone. */
export function localNow(d = new Date()) {
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

export async function addToGarden(p: { slug: string; sci: string; common: string; img?: string; inatId?: number }) {
  const { error } = await sb()
    .from("garden_plants")
    .upsert({ slug: p.slug, sci: p.sci, common: p.common, img: p.img ?? null, inat_id: p.inatId ?? null }, { onConflict: "user_id,sci", ignoreDuplicates: true });
  if (error) throw error;
  journalChanged();
}
