import QRCode from 'qrcode';
import { qrSvg, type DotStyle, type EyeStyle } from './qrStyle.ts';

export type QrRenderOptions = {
  fg: string; bg: string; level: 'L' | 'M' | 'Q' | 'H'; margin: number; size: number;
  dots?: DotStyle; eyes?: EyeStyle; logo?: string; logoSize?: number;
};

export const isStyled = (o: Pick<QrRenderOptions, 'dots' | 'eyes' | 'logo'>) => !!o.logo || (!!o.dots && o.dots !== 'Square') || (!!o.eyes && o.eyes !== 'Square');

/** A logo covers modules, so error correction is forced to High to keep the code scannable. */
export const effectiveLevel = (o: Pick<QrRenderOptions, 'level' | 'logo'>) => (o.logo ? 'H' : o.level);

function svgToPng(svg: string, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas is not available.'));
      ctx.drawImage(img, 0, 0, size, size);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not render the styled QR code.'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/** Plain codes use the library's own renderer; styled codes are drawn from the module matrix. */
export async function renderQr(payload: string, o: QrRenderOptions): Promise<{ png: string; svg: string }> {
  const level = effectiveLevel(o);
  if (!isStyled(o)) {
    const opts = { width: o.size, margin: o.margin, color: { dark: o.fg, light: o.bg }, errorCorrectionLevel: level };
    const [png, svg] = await Promise.all([QRCode.toDataURL(payload, opts), QRCode.toString(payload, { ...opts, type: 'svg' })]);
    return { png, svg };
  }
  const qr = QRCode.create(payload, { errorCorrectionLevel: level });
  const svg = qrSvg({ size: qr.modules.size, get: (r, c) => qr.modules.get(r, c) }, o, o.size);
  return { png: await svgToPng(svg, o.size), svg };
}

/** Reads an image file and shrinks it to a small PNG so it is cheap to keep in the workspace. */
export function loadLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) return reject(new Error('Choose a PNG, JPG, WebP or SVG image.'));
    if (file.size > 2_000_000) return reject(new Error('That image is larger than 2 MB.'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 160 / Math.max(img.width || 160, img.height || 160));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.width || 160) * scale));
      canvas.height = Math.max(1, Math.round((img.height || 160) * scale));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
    img.src = url;
  });
}
