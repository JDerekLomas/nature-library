"use client";

// The School portal's dealings with the database (supabase/004_school.sql). Everything is scoped by row-level
// security: a teacher sees their institution and classes, a student only the classes they joined.
import { sb } from "@/lib/me/supabase";
import type { Group } from "@/lib/me/naturalist";

export interface Institution {
  id: string; owner_id: string; name: string; kind: string; country: string | null; place: string | null;
  lat: number | null; lon: number | null;
}
export interface SchoolClass {
  id: string; institution_id: string; teacher_id: string; name: string; grade: string; year: string | null;
  pupils: string[]; archived: boolean; students_can_join: boolean; created_at: string;
}
export interface Obs {
  id: string; class_id: string; created_by: string | null; observer: string | null; lesson: string | null;
  inat_id: number | null; sci: string; common: string | null; grp: Group; img: string | null; seen_on: string;
  count: number | null; habitat: string | null; notes: string | null; created_at: string;
}
export interface Taught { class_id: string; lesson: string; taught_on: string; notes: string | null }
export interface Member { class_id: string; user_id: string; display_name: string; joined_at: string }

type Err = { code?: string; message?: string } | null | undefined;

/** The portal's tables have not been created in this database yet. */
export const notReady = (e: Err) => !!e && (e.code === "42P01" || e.code === "PGRST205" || e.code === "PGRST202" || /school_\w+.*(does not exist|not find)|Could not find the (table|function)/i.test(e.message ?? ""));

export const obsKey = (o: { inat_id: number | null; sci: string }) => (o.inat_id ? `i${o.inat_id}` : `s${o.sci.toLowerCase()}`);

export interface Overview {
  institutions: Institution[];
  classes: SchoolClass[];
  /** per class: distinct kinds seen, and lessons taught */
  species: Record<string, number>;
  taught: Record<string, number>;
  /** staff codes, for the institutions this person registered (nobody else can read them) */
  staffCodes: Record<string, string>;
}

/** Every row of a query, a thousand at a time: the API returns at most that many per request whatever is asked for. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: Err }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw error;
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return out;
}

export async function loadOverview(): Promise<Overview> {
  const c = sb();
  const [inst, cls, codes] = await Promise.all([
    c.from("school_institutions").select("*").order("created_at"),
    c.from("school_classes").select("*").order("created_at"),
    c.from("school_institution_codes").select("institution_id,code"),
  ]);
  if (inst.error) throw inst.error;
  if (cls.error) throw cls.error;
  if (codes.error) throw codes.error;
  const staffCodes = Object.fromEntries(((codes.data ?? []) as { institution_id: string; code: string }[]).map((x) => [x.institution_id, x.code]));
  const classes = (cls.data ?? []) as SchoolClass[];
  const species: Record<string, number> = {};
  const taught: Record<string, number> = {};
  if (classes.length) {
    const ids = classes.map((x) => x.id);
    const [obs, tau] = await Promise.all([
      allRows<Pick<Obs, "class_id" | "inat_id" | "sci">>((a, b) => c.from("school_observations").select("class_id,inat_id,sci").in("class_id", ids).order("id").range(a, b)),
      allRows<{ class_id: string }>((a, b) => c.from("school_lessons_taught").select("class_id").in("class_id", ids).order("class_id").order("lesson").range(a, b)),
    ]);
    const kinds = new Map<string, Set<string>>();
    for (const o of obs) {
      if (!kinds.has(o.class_id)) kinds.set(o.class_id, new Set());
      kinds.get(o.class_id)!.add(obsKey(o));
    }
    kinds.forEach((v, k) => (species[k] = v.size));
    for (const x of tau) taught[x.class_id] = (taught[x.class_id] ?? 0) + 1;
  }
  return { institutions: (inst.data ?? []) as Institution[], classes, species, taught, staffCodes };
}

/** About a kilometre: enough to list what lives around a school, not enough to find its gate. */
export const coarse = (n: number) => Math.round(n * 100) / 100;

export function csv(rows: (string | number | null | undefined)[][]) {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    // a leading =, +, - or @ (even behind spaces, a tab or a carriage return) would be run as a formula by a spreadsheet
    const safe = /^[\t\r ]*[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\n");
}
