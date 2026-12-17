import { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Upload } from 'lucide-react';

interface SignaturePadProps {
  value: string;
  onChange: (dataUrl: string) => void;
  label?: string;
  helperText?: string;
  placeholder?: string;
  allowImageImport?: boolean;
  height?: number;
}

export function SignaturePad({
  value,
  onChange,
  label,
  helperText,
  placeholder = 'Signez ici au doigt ou à la souris',
  allowImageImport = false,
  height = 136,
}: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const [hasStroke, setHasStroke] = useState(Boolean(value));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(260, Math.round(rect.width || 340));
    const cssH = height;

    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, cssW, cssH);

    if (value && value.startsWith('data:image/')) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, cssW, cssH);
        const pad = 8;
        const maxW = cssW - pad * 2;
        const maxH = cssH - pad * 2;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const drawW = img.width * ratio;
        const drawH = img.height * ratio;
        const dx = (cssW - drawW) / 2;
        const dy = (cssH - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      };
      img.src = value;
      setHasStroke(true);
    } else {
      setHasStroke(false);
    }
  }, [value, height]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;

    ctx.strokeStyle = '#0F172A';
    ctx.fillStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 1.2, 0, Math.PI * 2);
    ctx.fill();
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx || !lastPointRef.current) return;

    const pt = getPoint(e);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onChange(dataUrl);
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);
      }
    }
    setHasStroke(false);
    onChange('');
  };

  const handleImportImage = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const src = String(ev.target?.result || '');
      const img = new Image();
      img.onload = () => {
        const outCanvas = document.createElement('canvas');
        const maxW = 560;
        const maxH = 240;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        outCanvas.width = Math.max(120, Math.round(img.width * ratio));
        outCanvas.height = Math.max(60, Math.round(img.height * ratio));
        const octx = outCanvas.getContext('2d');
        if (octx) {
          octx.fillStyle = '#FFFFFF';
          octx.fillRect(0, 0, outCanvas.width, outCanvas.height);
          octx.drawImage(img, 0, 0, outCanvas.width, outCanvas.height);
          onChange(outCanvas.toDataURL('image/png'));
          setHasStroke(true);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {label && (
          <span className="text-xs font-bold text-[#0B172C] flex items-center gap-1.5">
            <PenTool className="w-3.5 h-3.5 text-[#E85D3F] shrink-0" />
            <span>{label}</span>
          </span>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {allowImageImport && (
            <>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-auto py-2 px-3 rounded-xl bg-[#0B172C] hover:bg-[#142544] border border-[#1E3254] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 leading-none transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#FFA38F] shrink-0" />
                <span>Importer</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleImportImage(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </>
          )}
          <button
            type="button"
            onClick={handleClear}
            disabled={!hasStroke}
            className="h-auto py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 disabled:opacity-45 border border-rose-200 text-xs font-bold text-rose-700 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 leading-none transition-colors shadow-2xs cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5 shrink-0" />
            <span>Effacer</span>
          </button>
        </div>
      </div>

      <div className="relative rounded-2xl overflow-hidden border-2 border-[#E6E0D4] focus-within:border-[#0B172C] bg-white shadow-inner transition-colors">
        <canvas
          ref={canvasRef}
          style={{ height: `${height}px` }}
          className="w-full block touch-none cursor-crosshair"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onPointerLeave={finishStroke}
        />
        {!hasStroke && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-[#718096] select-none px-4 text-center">
            <span className="text-xs font-medium">{placeholder}</span>
            <span className="mt-4 w-4/5 border-b border-dashed border-[#D6CFC2]" />
          </div>
        )}
      </div>

      {helperText && (
        <p className="text-[11px] text-[#718096] leading-snug">{helperText}</p>
      )}
    </div>
  );
}
