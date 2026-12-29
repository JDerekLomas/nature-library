"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** A species' picture. If the address no longer serves it, the picture gives way to `fallback` (nothing by default). */
export default function Face({ src, alt, className, eager, fallback = null }: { src: string; alt: string; className?: string; eager?: boolean; fallback?: ReactNode }) {
  const [dead, setDead] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // a picture that failed before the page woke up never fires onError: look once on arrival
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) setDead(true);
  }, []);
  if (dead) return <>{fallback}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" className={className} onError={() => setDead(true)} />;
}
