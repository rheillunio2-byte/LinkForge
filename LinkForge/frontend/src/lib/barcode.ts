import JsBarcode from 'jsbarcode';
import { formatHint } from './validate.ts';

/** Renders into any JsBarcode target and returns a friendly error message instead of throwing. */
export function renderBarcode(target: HTMLCanvasElement | SVGElement, value: string, format: string, opts: { fg?: string; bg?: string; height?: number; width?: number; displayValue?: boolean; fontSize?: number; margin?: number }): string {
  try {
    let valid = true;
    JsBarcode(target, value, {
      format,
      lineColor: opts.fg ?? '#111310',
      background: opts.bg ?? '#ffffff',
      height: opts.height ?? 100,
      width: opts.width ?? 2,
      displayValue: opts.displayValue ?? true,
      fontSize: opts.fontSize ?? 16,
      margin: opts.margin ?? 14,
      valid: (ok) => { valid = ok; },
    });
    return valid ? '' : `“${value}” is not valid for ${format}. ${formatHint(format)}`;
  } catch {
    return `“${value}” is not valid for ${format}. ${formatHint(format)}`;
  }
}
