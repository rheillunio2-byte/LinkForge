declare module 'jsbarcode' {
  interface JsBarcodeOptions {
    format?: string;
    width?: number;
    height?: number;
    displayValue?: boolean;
    fontSize?: number;
    margin?: number;
    lineColor?: string;
    background?: string;
    valid?: (valid: boolean) => void;
  }
  const JsBarcode: (element: string | SVGElement | HTMLCanvasElement | HTMLImageElement, text: string, options?: JsBarcodeOptions) => void;
  export default JsBarcode;
}
