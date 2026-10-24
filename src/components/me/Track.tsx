"use client";

import { useEffect } from "react";
import { logActivity } from "@/lib/me/session";

/** Records that a signed-in reader opened this page (towards the reading seals). Renders nothing. */
export default function Track({ kind, id }: { kind: string; id: string }) {
  useEffect(() => {
    const t = setTimeout(() => logActivity(kind, id), 4000); // a glance is not a read
    return () => clearTimeout(t);
  }, [kind, id]);
  return null;
}
