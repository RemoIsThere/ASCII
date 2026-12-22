import { computeRows } from './asciiEngine';
import { type AsciiFrame, type ConversionSettings, LIMITS } from './asciiTypes';
import { rgbaToAsciiFrame } from './asciiEngine';

export interface DecodedVideoInfo {
  name: string;
  duration: number;
  width: number;
  height: number;
  objectUrl: string;
}

export interface SampledRgbaFrame {
  rgba: Uint8ClampedArray;
  cols: number;
  rows: number;
  previewDataUrl?: string;
}

export function loadVideoMetadata(file: File): Promise<DecodedVideoInfo> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const onLoaded = () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      resolve({
        name: file.name.replace(/\.[^.]+$/, ''),
        duration,
        width: video.videoWidth || 640,
        height: video.videoHeight || 360,
        objectUrl,
      });
      cleanup();
    };

    const onError = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read this video file. Try an MP4, WebM, or MOV video.'));
      cleanup();
    };

    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('loadedmetadata', onLoaded);
    video.addEventListener('error', onError);
    video.src = objectUrl;
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const target = Math.max(0, Math.min(video.duration || 0, timeSec));
    if (Math.abs(video.currentTime - target) < 0.005 && video.readyState >= 2) {
      resolve();
      return;
    }
    const timeout = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 1500);

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Video decoding interrupted while seeking.'));
    };
    const cleanup = () => {
      window.clearTimeout(timeout);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    video.currentTime = target;
  });
}

export interface ExtractOptions {
  objectUrl: string;
  sourceWidth: number;
  sourceHeight: number;
  trimStart: number;
  trimEnd: number;
  settings: ConversionSettings;
  captureThumbnails?: boolean;
  onProgress?: (progress: number, current: number, total: number) => void;
  signal?: AbortSignal;
}

export interface ExtractedResult {
  cols: number;
  rows: number;
  rgbaFrames: SampledRgbaFrame[];
  asciiFrames: AsciiFrame[];
}

export async function extractVideoFrames(opts: ExtractOptions): Promise<ExtractedResult> {
  const {
    objectUrl,
    sourceWidth,
    sourceHeight,
    trimStart,
    trimEnd,
    settings,
    captureThumbnails = true,
    onProgress,
    signal,
  } = opts;

  const cols = settings.cols;
  const rows = computeRows(sourceWidth, sourceHeight, cols);
  const safeStart = Math.max(0, trimStart);
  const safeEnd = Math.max(safeStart + 0.25, trimEnd);
  const span = safeEnd - safeStart;
  const rawFrameCount = Math.max(1, Math.round(span * settings.fps));
  const frameCount = Math.min(LIMITS.maxFrames, rawFrameCount);
  const step = span / frameCount;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  await new Promise<void>((resolve, reject) => {
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Failed to decode video stream.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onErr);
  });

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sampleCtx) {
    throw new Error('Canvas 2D context is unavailable.');
  }

  const thumbWidth = 480;
  const thumbHeight = Math.max(120, Math.round((sourceHeight / Math.max(1, sourceWidth)) * thumbWidth));
  const thumbCanvas = captureThumbnails ? document.createElement('canvas') : null;
  if (thumbCanvas) {
    thumbCanvas.width = thumbWidth;
    thumbCanvas.height = thumbHeight;
  }
  const thumbCtx = thumbCanvas ? thumbCanvas.getContext('2d') : null;

  const rgbaFrames: SampledRgbaFrame[] = [];
  const asciiFrames: AsciiFrame[] = [];

  for (let i = 0; i < frameCount; i++) {
    if (signal?.aborted) {
      throw new DOMException('Conversion cancelled', 'AbortError');
    }

    const timeSec = Math.min(safeEnd, safeStart + i * step);
    await seekVideo(video, timeSec);

    sampleCtx.drawImage(video, 0, 0, cols, rows);
    const imgData = sampleCtx.getImageData(0, 0, cols, rows);
    const copy = new Uint8ClampedArray(imgData.data);

    let previewDataUrl: string | undefined;
    if (thumbCanvas && thumbCtx) {
      thumbCtx.drawImage(video, 0, 0, thumbWidth, thumbHeight);
      previewDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.65);
    }

    rgbaFrames.push({ rgba: copy, cols, rows, previewDataUrl });
    asciiFrames.push(rgbaToAsciiFrame(copy, cols, rows, settings));

    onProgress?.((i + 1) / frameCount, i + 1, frameCount);
  }

  video.src = '';
  return { cols, rows, rgbaFrames, asciiFrames };
}

/**
 * Re-renders already-sampled RGBA buffers into ASCII frames instantaneously
 * when the user adjusts charset, color mode, brightness, contrast, invert, or dithering.
 */
export function restyleRgbaFrames(
  rgbaFrames: SampledRgbaFrame[],
  settings: ConversionSettings,
): AsciiFrame[] {
  return rgbaFrames.map((f) => rgbaToAsciiFrame(f.rgba, f.cols, f.rows, settings));
}
