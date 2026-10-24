/* eslint-disable @next/next/no-img-element */
export default function Avatar({ name, url, size = 40 }: { name: string; url?: string | null; size?: number }) {
  const initial = (name.trim()[0] ?? "·").toUpperCase();
  return url ? (
    <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" className="rounded-full border border-ink object-cover bg-paper-3" style={{ width: size, height: size }} />
  ) : (
    <span className="inline-flex items-center justify-center rounded-full border border-ink bg-moss text-paper font-display" style={{ width: size, height: size, fontSize: size * 0.48 }}>
      {initial}
    </span>
  );
}
