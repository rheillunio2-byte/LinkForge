// Pure SVG renderer for styled QR codes (dot shapes, eye shapes, centre logo). No browser APIs, so it is unit-tested in Node.

export type DotStyle = 'Square' | 'Rounded' | 'Dots';
export type EyeStyle = 'Square' | 'Rounded' | 'Circle';

export type Matrix = { size: number; get(row: number, col: number): number | boolean };

export type StyleOptions = {
  fg: string;
  bg: string;
  margin: number;
  dots?: DotStyle;
  eyes?: EyeStyle;
  /** PNG/JPEG/WebP data URL. Anything else is ignored. */
  logo?: string;
  /** Logo width as a percentage of the code (clamped to 10–26 so the code stays scannable). */
  logoSize?: number;
};

const LOGO_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export const isSafeLogo = (v: unknown): v is string => typeof v === 'string' && v.length < 250_000 && LOGO_RE.test(v);
const num = (n: number) => +n.toFixed(3);

export function qrSvg(matrix: Matrix, o: StyleOptions, px = 320): string {
  const { size } = matrix;
  const m = Math.max(0, Math.min(10, o.margin));
  const total = size + m * 2;
  const fg = COLOR_RE.test(o.fg) ? o.fg : '#000000';
  const bg = COLOR_RE.test(o.bg) ? o.bg : '#ffffff';
  const dots = o.dots ?? 'Square';
  const eyes = o.eyes ?? 'Square';
  const logo = isSafeLogo(o.logo) ? o.logo : null;
  const logoW = logo ? (size * Math.max(10, Math.min(26, o.logoSize ?? 20))) / 100 : 0;
  const c = total / 2;
  const half = logoW / 2 + 0.75; // plate = logo + 0.75 module padding

  const inFinder = (r: number, col: number) => (r < 7 && col < 7) || (r < 7 && col >= size - 7) || (r >= size - 7 && col < 7);
  const underLogo = (r: number, col: number) => !!logo && Math.abs(col + m + 0.5 - c) <= half && Math.abs(r + m + 0.5 - c) <= half;

  let body = '';
  for (let r = 0; r < size; r++) {
    for (let col = 0; col < size; col++) {
      if (!matrix.get(r, col) || inFinder(r, col) || underLogo(r, col)) continue;
      const x = col + m;
      const y = r + m;
      body += dots === 'Dots' ? `<circle cx="${x + 0.5}" cy="${y + 0.5}" r="0.45"/>` : dots === 'Rounded' ? `<rect x="${x + 0.04}" y="${y + 0.04}" width="0.92" height="0.92" rx="0.32"/>` : `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
    }
  }

  const eye = (col: number, row: number) => {
    const x = col + m;
    const y = row + m;
    if (eyes === 'Circle') return `<circle cx="${x + 3.5}" cy="${y + 3.5}" r="3" fill="none" stroke="${fg}" stroke-width="1"/><circle cx="${x + 3.5}" cy="${y + 3.5}" r="1.5"/>`;
    const rx = eyes === 'Rounded' ? 1.7 : 0;
    return `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="${rx}" fill="none" stroke="${fg}" stroke-width="1"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="${eyes === 'Rounded' ? 0.9 : 0}"/>`;
  };

  const plate = logo
    ? `<rect x="${num(c - half)}" y="${num(c - half)}" width="${num(half * 2)}" height="${num(half * 2)}" rx="1.2" fill="${bg}"/><image href="${logo}" x="${num(c - logoW / 2)}" y="${num(c - logoW / 2)}" width="${num(logoW)}" height="${num(logoW)}" preserveAspectRatio="xMidYMid meet"/>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${px}" height="${px}"${dots === 'Square' && eyes === 'Square' ? ' shape-rendering="crispEdges"' : ''}><rect width="${total}" height="${total}" fill="${bg}"/><g fill="${fg}">${body}${eye(0, 0)}${eye(size - 7, 0)}${eye(0, size - 7)}</g>${plate}</svg>`;
}
