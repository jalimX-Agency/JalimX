/**
 * A logo as people have it (a huge PNG, a scan with wide white margins, an
 * SVG) drawn down to the small picture the dashboard shows beside a name.
 * Done here because the server has no image library, and an SVG is only safe
 * to keep once it is a plain picture.
 */

/** Twice the largest size it is shown at, with room to spare. */
const SIZE = 256;
/** Big enough to find the margins exactly. */
const WORK = 1024;

function load(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This file is not an image the browser can read. Use PNG, JPG, WebP or SVG."));
    };
    img.src = url;
  });
}

function canvas(width: number, height: number) {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(width));
  el.height = Math.max(1, Math.round(height));
  const ctx = el.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser could not read the image.");
  ctx.imageSmoothingQuality = "high";
  return { el, ctx };
}

/** The part that is drawn on: without the see-through or white margins. */
function inside(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const { data } = ctx.getImageData(0, 0, w, h);
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 12 || (data[i] > 246 && data[i + 1] > 246 && data[i + 2] > 246)) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  // All white: a white logo on nothing. Leave it as it came.
  return right < 0 ? { x: 0, y: 0, w, h } : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

export async function smallLogo(file: File): Promise<File> {
  const img = await load(file);
  // An SVG may carry no size of its own.
  const iw = img.naturalWidth || WORK;
  const ih = img.naturalHeight || WORK;
  const svg = file.type === "image/svg+xml";
  const fit = Math.min(svg ? Infinity : 1, WORK / Math.max(iw, ih));
  const big = canvas(iw * fit, ih * fit);
  big.ctx.drawImage(img, 0, 0, big.el.width, big.el.height);

  const box = inside(big.ctx, big.el.width, big.el.height);
  const down = Math.min(1, SIZE / Math.max(box.w, box.h));
  const out = canvas(box.w * down, box.h * down);
  out.ctx.drawImage(big.el, box.x, box.y, box.w, box.h, 0, 0, out.el.width, out.el.height);

  const blob = await new Promise<Blob | null>((done) => out.el.toBlob(done, "image/png"));
  if (!blob) throw new Error("This browser could not read the image.");
  return new File([blob], "logo.png", { type: "image/png" });
}
