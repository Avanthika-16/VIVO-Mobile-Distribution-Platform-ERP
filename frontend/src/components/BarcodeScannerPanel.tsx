import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, CameraOff, ScanBarcode, Search, X } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';

export function BarcodeScannerPanel({
  onScan,
  scanning,
  onToggleScanning,
  placeholder = 'Scan Code 128 barcode or enter IMEI manually...',
  disabled = false,
  feedback,
}: {
  onScan: (code: string) => Promise<void> | void;
  scanning: boolean;
  onToggleScanning: (next: boolean) => void;
  placeholder?: string;
  disabled?: boolean;
  feedback?: { type: 'success' | 'error' | 'warning'; message: string } | null;
}) {
  const [inputValue, setInputValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [busy, setBusy] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const regionId = useId().replace(/:/g, '_');

  useEffect(() => {
    if (scanning && inputRef.current) {
      inputRef.current.focus();
    }
  }, [scanning]);

  const submitCode = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || busy) return;

    // Prevent accidental repeated scans of the exact same code within 1.2 seconds
    const now = Date.now();
    if (lastScanRef.current.code === clean && now - lastScanRef.current.ts < 1200) {
      setInputValue('');
      return;
    }
    lastScanRef.current = { code: clean, ts: now };

    setBusy(true);
    try {
      await onScan(clean);
    } finally {
      setBusy(false);
      setInputValue('');
      if (scanning) {
        setTimeout(() => inputRef.current?.focus(), 30);
      }
    }
  };

  useEffect(() => {
    if (!cameraOpen) {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => {
          scannerRef.current?.clear();
          scannerRef.current = null;
        });
      }
      return;
    }

    setCameraError('');
    const html5QrCode = new Html5Qrcode(regionId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 260, height: 120 } },
        (decodedText) => {
          submitCode(decodedText);
        },
        () => {}
      )
      .catch((err) => {
        setCameraError(typeof err === 'string' ? err : err?.message || 'Unable to access camera.');
      });

    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {}).finally(() => {
          scannerRef.current?.clear();
          scannerRef.current = null;
        });
      }
    };
  }, [cameraOpen]);

  return (
    <div className="erp-card p-4 space-y-3 border-cyan-500/30">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className={`w-2.5 h-2.5 rounded-full ${scanning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
            {scanning ? 'Scanner Active — Ready for USB / Camera / Manual Input' : 'Barcode Scanner'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const next = !scanning;
              onToggleScanning(next);
              if (!next) setCameraOpen(false);
            }}
            className={scanning ? 'erp-btn-ghost border-rose-500/40 text-rose-300 text-xs' : 'erp-btn-primary text-xs'}
          >
            <ScanBarcode className="w-4 h-4" />
            {scanning ? 'Stop Scanning' : 'Start Scanning'}
          </button>

          {scanning && (
            <button
              type="button"
              onClick={() => setCameraOpen((v) => !v)}
              className="erp-btn-ghost text-xs border-purple-500/40 text-purple-300"
            >
              {cameraOpen ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
              {cameraOpen ? 'Close Camera' : 'Camera Scan'}
            </button>
          )}
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitCode(inputValue);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <ScanBarcode className="w-4 h-4 text-cyan-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            ref={inputRef}
            disabled={disabled || busy}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={placeholder}
            className="erp-input pl-10 w-full font-mono text-sm"
          />
        </div>
        <button type="submit" disabled={disabled || busy || !inputValue.trim()} className="erp-btn-primary px-5 text-xs">
          <Search className="w-4 h-4" />
          {busy ? 'Checking...' : 'Add Device'}
        </button>
      </form>

      {cameraOpen && (
        <div className="rounded-xl border border-purple-500/30 bg-black/50 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs text-purple-300">
            <span>Point camera at Code 128 barcode label</span>
            <button type="button" onClick={() => setCameraOpen(false)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          {cameraError ? (
            <div className="text-xs text-rose-400 py-2">{cameraError}</div>
          ) : (
            <div id={regionId} className="max-w-sm mx-auto rounded-lg overflow-hidden" />
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`px-3 py-2 rounded-xl text-xs font-medium border ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : feedback.type === 'warning'
              ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
}
