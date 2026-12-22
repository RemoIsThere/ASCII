import { useEffect, useRef, useState } from 'react';
import { Film, Upload } from 'lucide-react';
import { parseAnsiLine } from '../utils/asciiEngine';
import { type AsciiFrame, type ColorMode, type CompareMode } from '../utils/asciiTypes';

export interface AsciiViewportProps {
  frame: AsciiFrame | null;
  rgba?: Uint8ClampedArray | null;
  thumbDataUrl?: string | null;
  cols: number;
  rows: number;
  colorMode: ColorMode;
  compareMode: CompareMode;
  isPlaying: boolean;
  isConverting: boolean;
  progress: number;
  onFileDrop: (file: File) => void;
  onUploadClick: () => void;
  compact?: boolean;
}

function computeGridBox(width: number, height: number, cols: number, rows: number) {
  const padX = Math.max(8, Math.round(width * 0.025));
  const padY = Math.max(8, Math.round(height * 0.04));
  const availW = Math.max(10, width - padX * 2);
  const availH = Math.max(10, height - padY * 2);
  const fontSizeFromW = (availW / Math.max(1, cols)) / 0.6;
  const fontSizeFromH = (availH / Math.max(1, rows)) / 1.15;
  const fontSize = Math.max(5, Math.min(20, Math.min(fontSizeFromW, fontSizeFromH)));
  const cellW = fontSize * 0.6;
  const cellH = fontSize * 1.15;
  const gridW = cellW * cols;
  const gridH = cellH * rows;
  const startX = Math.floor((width - gridW) / 2);
  const startY = Math.floor((height - gridH) / 2);
  return { fontSize, cellW, cellH, gridW, gridH, startX, startY };
}

function drawAsciiToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: AsciiFrame,
  cols: number,
  rows: number,
  colorMode: ColorMode,
) {
  ctx.fillStyle = '#080A0C';
  ctx.fillRect(0, 0, width, height);

  const { fontSize, cellW, cellH, startX, startY } = computeGridBox(width, height, cols, rows);

  ctx.font = `500 ${fontSize}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
  ctx.textBaseline = 'top';

  const defaultColor =
    colorMode === 'phosphor'
      ? '#4ADE80'
      : colorMode === 'amber'
        ? '#FBBF24'
        : '#E8EAEE';

  if (colorMode === 'mono' || colorMode === 'phosphor' || colorMode === 'amber') {
    const lines = frame.plain.split('\n');
    ctx.fillStyle = defaultColor;
    for (let y = 0; y < lines.length && y < rows; y++) {
      ctx.fillText(lines[y], startX, startY + y * cellH);
    }
    return;
  }

  const lines = frame.ansi.split('\n');
  for (let y = 0; y < lines.length && y < rows; y++) {
    const spans = parseAnsiLine(lines[y]);
    let colOffset = 0;
    for (let s = 0; s < spans.length; s++) {
      const span = spans[s];
      ctx.fillStyle = span.color || defaultColor;
      ctx.fillText(span.text, startX + colOffset * cellW, startY + y * cellH);
      colOffset += span.text.length;
    }
  }
}

function drawRgbaToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  cols: number,
  rows: number,
) {
  ctx.fillStyle = '#080A0C';
  ctx.fillRect(0, 0, width, height);

  const off = document.createElement('canvas');
  off.width = cols;
  off.height = rows;
  const offCtx = off.getContext('2d');
  if (!offCtx) return;
  const imgData = offCtx.createImageData(cols, rows);
  imgData.data.set(rgba);
  offCtx.putImageData(imgData, 0, 0);

  const { gridW, gridH, startX, startY } = computeGridBox(width, height, cols, rows);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, startX, startY, gridW, gridH);
}

export function AsciiViewport({
  frame,
  rgba,
  thumbDataUrl,
  cols,
  rows,
  colorMode,
  compareMode,
  isPlaying,
  isConverting,
  progress,
  onFileDrop,
  onUploadClick,
  compact = false,
}: AsciiViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const asciiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: compact ? 360 : 880, height: compact ? 200 : 460 });
  const [splitPos, setSplitPos] = useState(50);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!frame || !asciiCanvasRef.current) return;
    const canvas = asciiCanvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = compareMode === 'side-by-side' ? Math.floor(size.width / 2) : size.width;
    const targetH = size.height;
    if (canvas.width !== Math.round(targetW * dpr) || canvas.height !== Math.round(targetH * dpr)) {
      canvas.width = Math.round(targetW * dpr);
      canvas.height = Math.round(targetH * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAsciiToCanvas(ctx, targetW, targetH, frame, cols, rows, colorMode);
  }, [frame, cols, rows, colorMode, compareMode, size]);

  useEffect(() => {
    if (compareMode === 'ascii' || !origCanvasRef.current) return;
    const canvas = origCanvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = compareMode === 'side-by-side' ? Math.floor(size.width / 2) : size.width;
    const targetH = size.height;
    if (canvas.width !== Math.round(targetW * dpr) || canvas.height !== Math.round(targetH * dpr)) {
      canvas.width = Math.round(targetW * dpr);
      canvas.height = Math.round(targetH * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (thumbDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.fillStyle = '#080A0C';
        ctx.fillRect(0, 0, targetW, targetH);
        const scale = Math.min(targetW / img.width, targetH / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
      };
      img.src = thumbDataUrl;
    } else if (rgba) {
      drawRgbaToCanvas(ctx, targetW, targetH, rgba, cols, rows);
    } else {
      ctx.fillStyle = '#080A0C';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.fillStyle = '#647082';
      ctx.font = '13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Original video source unavailable for this reel', targetW / 2, targetH / 2);
      ctx.textAlign = 'start';
    }
  }, [rgba, thumbDataUrl, cols, rows, compareMode, size]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      onFileDrop(file);
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="ascii-viewport"
      data-state={isConverting ? 'converting' : frame ? (isPlaying ? 'playing' : 'paused') : 'empty'}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
      className={`relative w-full overflow-hidden rounded-xl border bg-[#080A0C] transition-colors ${
        isDraggingOver ? 'border-[#22C55E]' : 'border-[#232832]'
      } ${compact ? 'h-[175px]' : 'h-[340px] sm:h-[420px] lg:h-[480px]'}`}
    >
      {/* Side-by-side comparison mode */}
      {frame && compareMode === 'side-by-side' && (
        <div className="grid h-full w-full grid-cols-2 divide-x divide-[#232832]">
          <div className="relative h-full w-full">
            <canvas ref={origCanvasRef} className="block h-full w-full" aria-label="Original source frame" />
            <span className="pointer-events-none absolute left-3 top-2.5 text-xs font-medium text-[#E8EAEE]/80">
              Original
            </span>
          </div>
          <div className="relative h-full w-full">
            <canvas ref={asciiCanvasRef} className="block h-full w-full" aria-label="ASCII output frame" />
            <span className="pointer-events-none absolute left-3 top-2.5 text-xs font-medium text-[#E8EAEE]/80">
              ASCII
            </span>
          </div>
        </div>
      )}

      {/* Original-only mode */}
      {frame && compareMode === 'original' && (
        <canvas ref={origCanvasRef} className="block h-full w-full" aria-label="Original video frame" />
      )}

      {/* ASCII-only or Split Wipe mode */}
      {frame && (compareMode === 'ascii' || compareMode === 'split') && (
        <>
          <canvas
            ref={asciiCanvasRef}
            className="block h-full w-full"
            aria-label="Converted ASCII video viewport"
          />
          {compareMode === 'split' && (
            <>
              <div
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
              >
                <canvas
                  ref={origCanvasRef}
                  className="block h-full w-full"
                  aria-label="Original video comparison layer"
                />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 w-px bg-[#22C55E]"
                style={{ left: `${splitPos}%` }}
              />
              <label className="sr-only" htmlFor="split-wipe-slider">
                Split comparison position
              </label>
              <input
                id="split-wipe-slider"
                type="range"
                min={5}
                max={95}
                value={splitPos}
                onChange={(e) => setSplitPos(Number(e.target.value))}
                className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
              />
              <span className="pointer-events-none absolute left-3 top-2.5 text-xs font-medium text-[#E8EAEE]/80">
                Original
              </span>
              <span className="pointer-events-none absolute right-3 top-2.5 text-xs font-medium text-[#E8EAEE]/80">
                ASCII
              </span>
            </>
          )}
        </>
      )}

      {/* Empty state */}
      {!frame && !isConverting && (
        <div className="flex h-full flex-col items-center justify-center px-6 text-center">
          <Film className="mb-3 h-8 w-8 text-[#647082]" aria-hidden="true" />
          <p className="font-display text-lg font-semibold text-[#E8EAEE]">
            Drop a video file to convert it to ASCII
          </p>
          <p className="mt-1.5 max-w-sm text-sm text-[#949EAD]">
            MP4, WebM, or MOV. Processing runs locally in your browser so nothing leaves your device until you publish a command.
          </p>
          <button
            type="button"
            onClick={onUploadClick}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#062010] transition-colors hover:bg-[#16A34A] cursor-pointer"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Choose Video</span>
          </button>
        </div>
      )}

      {/* Converting progress overlay */}
      {isConverting && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#080A0C]/90 px-6 text-center backdrop-blur-xs">
          <p className="font-display text-base font-semibold text-[#E8EAEE]">
            Converting video frames
          </p>
          <p className="mt-1 font-mono text-xs tabular-nums text-[#949EAD]">
            {Math.round(progress * 100)}% complete
          </p>
          <div className="mt-4 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-[#232832]">
            <div
              className="h-full bg-[#22C55E] transition-transform duration-150 origin-left"
              style={{ transform: `scaleX(${Math.max(0.04, progress)})` }}
            />
          </div>
        </div>
      )}

      {/* Drag-and-drop highlight overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#080A0C]/80">
          <p className="font-display text-lg font-semibold text-[#22C55E]">
            Release to convert video
          </p>
        </div>
      )}
    </div>
  );
}
