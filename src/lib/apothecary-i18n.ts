import type { Lang } from "@/i18n/config";
import type { Condition } from "./apothecary";
import es from "../../data/apothecary/conditions.redflags.es.json";

/** Warning signs for a condition in the reader's language (safety text is never left untranslated). */
export function redFlagsIn(lang: Lang, c: Condition) {
  if (lang === "es") return (es as Record<string, string>)[c.id] ?? c.redFlags;
  return c.redFlags;
}
