import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { Download, Printer } from 'lucide-react';

export function BarcodeCanvas({
  value,
  height = 48,
  width = 1.8,
  displayValue = true,
  className = '',
}: {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  className?: string;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: 'CODE128',
        lineColor: '#0f172a',
        background: '#ffffff',
        width,
        height,
        displayValue,
        fontSize: 12,
        font: 'monospace',
        margin: 6,
      });
    } catch {
      // ignore invalid characters
    }
  }, [value, height, width, displayValue]);

  if (!value) return null;
  return <svg ref={svgRef} className={`max-w-full ${className}`} />;
}

export function downloadBarcodePng(value: string, title: string, subtitle?: string) {
  const canvas = document.createElement('canvas');
  const barcodeCanvas = document.createElement('canvas');
  try {
    JsBarcode(barcodeCanvas, value, {
      format: 'CODE128',
      lineColor: '#000000',
      background: '#ffffff',
      width: 2,
      height: 64,
      displayValue: true,
      fontSize: 14,
      margin: 10,
    });
  } catch {
    return;
  }

  const padding = 16;
  const headerH = subtitle ? 44 : 26;
  canvas.width = Math.max(320, barcodeCanvas.width + padding * 2);
  canvas.height = barcodeCanvas.height + headerH + padding * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(title, padding, padding + 14);

  if (subtitle) {
    ctx.fillStyle = '#475569';
    ctx.font = '11px monospace';
    ctx.fillText(subtitle, padding, padding + 32);
  }

  ctx.drawImage(barcodeCanvas, (canvas.width - barcodeCanvas.width) / 2, padding + headerH);

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `barcode-${value}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function BarcodeLabelCard({
  brand = 'Vivo',
  model,
  variantCode,
  specs,
  imei,
  serialNumber,
  barcode,
  onPrint,
  onDownload,
}: {
  brand?: string;
  model: string;
  variantCode?: string;
  specs?: string;
  imei?: string;
  serialNumber?: string | null;
  barcode: string;
  onPrint?: () => void;
  onDownload?: () => void;
}) {
  const title = `${brand} ${model}`;
  const sub = [variantCode, specs, serialNumber ? `Internal ID: ${serialNumber}` : ''].filter(Boolean).join(' • ');
  const downloadSub = [imei ? `IMEI: ${imei}` : '', serialNumber ? `ID: ${serialNumber}` : ''].filter(Boolean).join(' | ');

  return (
    <div className="rounded-xl border border-slate-300 bg-white text-slate-900 p-4 space-y-2 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold leading-tight">{title}</div>
          {sub && <div className="text-[11px] text-slate-600">{sub}</div>}
          {imei && <div className="text-[11px] font-mono text-slate-700 mt-0.5">IMEI: {imei}</div>}
        </div>
        <div className="flex gap-1.5 print:hidden">
          {onDownload && (
            <button
              type="button"
              onClick={() => {
                downloadBarcodePng(barcode, title, downloadSub || undefined);
                onDownload();
              }}
              className="px-2 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-[11px] font-medium inline-flex items-center gap-1"
              title="Download PNG"
            >
              <Download className="w-3 h-3" /> PNG
            </button>
          )}
          {onPrint && (
            <button
              type="button"
              onClick={onPrint}
              className="px-2 py-1 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 text-[11px] font-medium inline-flex items-center gap-1"
              title="Print Label"
            >
              <Printer className="w-3 h-3" /> Print
            </button>
          )}
        </div>
      </div>
      <div className="flex justify-center pt-1">
        <BarcodeCanvas value={barcode} height={46} width={1.7} />
      </div>
    </div>
  );
}
