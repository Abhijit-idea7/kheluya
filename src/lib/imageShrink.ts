/**
 * Shrink a picture in the browser before it is uploaded, so the shop loads fast on phones.
 * A phone photo of 3–8 MB becomes a ~150–300 KB WebP (big, for the product page) and a
 * ~30–60 KB one (small, for cards, the cart and thumbnails).
 */
export const BIG_SIDE = 1600;
export const SMALL_SIDE = 640;

async function decode(src: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(src, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    } catch {
      /* fall back below */
    }
  }
  const url = URL.createObjectURL(src);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export async function shrink(src: Blob, maxSide: number, quality = 0.82): Promise<Blob> {
  const img = await decode(src);
  const w0 = 'naturalWidth' in img ? img.naturalWidth : img.width;
  const h0 = 'naturalHeight' in img ? img.naturalHeight : img.height;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#ffffff'; // transparent PNGs get a white background
  g.fillRect(0, 0, w, h);
  g.drawImage(img as CanvasImageSource, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', quality));
  if (blob && blob.type === 'image/webp') return blob;
  // very old browsers cannot make WebP: use JPEG
  return (await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality)))!;
}

/** Both sizes for one picture. */
export async function shrinkBoth(src: Blob): Promise<{ big: Blob; small: Blob; ext: 'webp' | 'jpg' }> {
  const big = await shrink(src, BIG_SIDE, 0.82);
  const small = await shrink(src, SMALL_SIDE, 0.8);
  return { big, small, ext: big.type === 'image/webp' ? 'webp' : 'jpg' };
}
