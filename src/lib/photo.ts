// Reading readers' photographs in the browser, whatever the camera.
const HEIC2ANY = "https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js";

function loadScript(src: string) {
  return new Promise<void>((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => res();
    el.onerror = () => rej(new Error("load failed"));
    document.head.appendChild(el);
  });
}

const isHeic = (f: Blob & { name?: string }) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name ?? "");

/** iPhone photos are often HEIC, which Chrome and Firefox cannot decode: convert those to JPEG in the browser. */
export async function toJpegIfNeeded(file: File): Promise<Blob> {
  if (!isHeic(file)) return file;
  await loadScript(HEIC2ANY);
  const heic2any = (window as unknown as { heic2any: (o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]> }).heic2any;
  const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  return Array.isArray(out) ? out[0] : out;
}

export async function toBitmap(file: Blob) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  } catch {
    // some browsers reject the options object; and HEIC may slip through without a .heic name
    try {
      return await createImageBitmap(file);
    } catch {
      if (!isHeic(file as File)) {
        await loadScript(HEIC2ANY);
        const heic2any = (window as unknown as { heic2any: (o: { blob: Blob; toType: string; quality: number }) => Promise<Blob | Blob[]> }).heic2any;
        const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 }).catch(() => null);
        if (out) return createImageBitmap(Array.isArray(out) ? out[0] : out);
      }
      throw new Error("unreadable");
    }
  }
}

/** A preview drawn from the decoded image, so what you see is exactly what the desk reads. */
