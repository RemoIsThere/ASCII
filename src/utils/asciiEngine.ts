import {
  type AsciiFrame,
  type AsciiReel,
  CHARSET_OPTIONS,
  type CharsetId,
  type ColorMode,
  type ConversionSettings,
  LIMITS,
} from './asciiTypes';

const ESC = '\x1b';
const ANSI_RESET = `${ESC}[0m`;
const PHOSPHOR_PREFIX = `${ESC}[38;2;74;222;128m`;
const AMBER_PREFIX = `${ESC}[38;2;251;191;36m`;

export function getCharsetString(charsetId: CharsetId): string {
  const found = CHARSET_OPTIONS.find((item) => item.id === charsetId);
  return found ? found.chars : CHARSET_OPTIONS[0].chars;
}

/**
 * Computes terminal row count compensating for monospace character cells
 * being roughly twice as tall as they are wide.
 */
export function computeRows(
  sourceWidth: number,
  sourceHeight: number,
  cols: number,
  charAspect: number = LIMITS.charAspect,
): number {
  const safeCols = Math.max(LIMITS.minCols, Math.min(LIMITS.maxCols, Math.round(cols)));
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return Math.round(safeCols * 0.35);
  }
  const rawRows = (sourceHeight / sourceWidth) * safeCols * charAspect;
  return Math.max(LIMITS.minRows, Math.min(LIMITS.maxRows, Math.round(rawRows)));
}

/**
 * Converts RGB (0..255) into perceptual luminance normalized to [0, 1].
 */
export function rgbToLuminance(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Applies brightness (-100..100) and contrast (-100..100) adjustments to normalized luminance.
 */
export function adjustLuminance(value: number, brightness: number, contrast: number): number {
  const bShift = brightness / 100;
  // Standard contrast curve factor mapping -100..100 smoothly
  const cClamped = Math.max(-99, Math.min(99, contrast)) * 2.55;
  const factor = (259 * (cClamped + 255)) / (255 * (259 - cClamped));
  const centered = (value - 0.5) * factor + 0.5 + bShift;
  if (centered <= 0) return 0;
  if (centered >= 1) return 1;
  return centered;
}

/**
 * Quantizes 24-bit RGB into standard xterm 256-color index (16..231 cube or 232..255 grayscale).
 */
export function rgbToAnsi256(r: number, g: number, b: number): number {
  if (Math.abs(r - g) < 8 && Math.abs(g - b) < 8) {
    const avg = (r + g + b) / 3;
    if (avg < 8) return 16;
    if (avg > 248) return 231;
    return Math.round(((avg - 8) / 247) * 24) + 232;
  }
  const ri = Math.round((r / 255) * 5);
  const gi = Math.round((g / 255) * 5);
  const bi = Math.round((b / 255) * 5);
  return 16 + 36 * ri + 6 * gi + bi;
}

/**
 * Converts an RGBA image buffer (cols * rows * 4) into a plain-text + ANSI ASCII frame.
 * Optionally applies Floyd-Steinberg error diffusion dithering for richer midtones.
 */
export function rgbaToAsciiFrame(
  rgba: Uint8ClampedArray,
  cols: number,
  rows: number,
  settings: ConversionSettings,
): AsciiFrame {
  const ramp = getCharsetString(settings.charset);
  const maxIdx = ramp.length - 1;
  const count = cols * rows;
  const lumBuffer = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const alpha = rgba[p + 3] / 255;
    const r = rgba[p] * alpha;
    const g = rgba[p + 1] * alpha;
    const b = rgba[p + 2] * alpha;
    let lum = adjustLuminance(rgbToLuminance(r, g, b), settings.brightness, settings.contrast);
    if (settings.invert) {
      lum = 1 - lum;
    }
    lumBuffer[i] = lum;
  }

  const plainLines: string[] = [];
  const ansiLines: string[] = [];
  const useTrueColor = settings.colorMode === 'truecolor';
  const use256 = settings.colorMode === 'ansi256';
  const useColoredCells = useTrueColor || use256;

  for (let y = 0; y < rows; y++) {
    let plainRow = '';
    let ansiRow = '';
    let lastColorKey = '';

    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const lum = Math.max(0, Math.min(1, lumBuffer[idx]));
      const quantizedLevel = Math.round(lum * maxIdx);
      const ch = ramp[quantizedLevel];
      plainRow += ch;

      if (settings.dither && maxIdx > 0) {
        const quantizedLum = quantizedLevel / maxIdx;
        const err = lum - quantizedLum;
        if (x + 1 < cols) lumBuffer[idx + 1] += err * (7 / 16);
        if (y + 1 < rows) {
          if (x > 0) lumBuffer[idx + cols - 1] += err * (3 / 16);
          lumBuffer[idx + cols] += err * (5 / 16);
          if (x + 1 < cols) lumBuffer[idx + cols + 1] += err * (1 / 16);
        }
      }

      if (useColoredCells) {
        if (ch === ' ') {
          // Space carries no foreground glyph; avoid redundant color codes
          if (lastColorKey !== 'space') {
            ansiRow += ' ';
          } else {
            ansiRow += ' ';
          }
          continue;
        }
        const p = idx * 4;
        const alpha = rgba[p + 3] / 255;
        let r = Math.round(rgba[p] * alpha);
        let g = Math.round(rgba[p + 1] * alpha);
        let b = Math.round(rgba[p + 2] * alpha);
        if (settings.invert) {
          r = 255 - r;
          g = 255 - g;
          b = 255 - b;
        }
        // Subtle boost for dark-but-visible glyphs in truecolor terminals
        const lumBoost = 1 + (1 - Math.max(r, g, b) / 255) * 0.12;
        r = Math.min(255, Math.round(r * lumBoost));
        g = Math.min(255, Math.round(g * lumBoost));
        b = Math.min(255, Math.round(b * lumBoost));

        if (useTrueColor) {
          // Bucket slightly (step 4) to keep stream compact with near-zero visual loss
          const rq = r & ~3;
          const gq = g & ~3;
          const bq = b & ~3;
          const key = `${rq};${gq};${bq}`;
          if (key !== lastColorKey) {
            ansiRow += `${ESC}[38;2;${rq};${gq};${bq}m`;
            lastColorKey = key;
          }
          ansiRow += ch;
        } else {
          const c256 = rgbToAnsi256(r, g, b);
          const key = `${c256}`;
          if (key !== lastColorKey) {
            ansiRow += `${ESC}[38;5;${c256}m`;
            lastColorKey = key;
          }
          ansiRow += ch;
        }
      }
    }

    plainLines.push(plainRow);
    if (useColoredCells) {
      ansiLines.push(ansiRow + ANSI_RESET);
    }
  }

  const plain = plainLines.join('\n');
  let ansi = plain;

  if (useColoredCells) {
    ansi = ansiLines.join('\n');
  } else if (settings.colorMode === 'phosphor') {
    ansi = `${PHOSPHOR_PREFIX}${plain}${ANSI_RESET}`;
  } else if (settings.colorMode === 'amber') {
    ansi = `${AMBER_PREFIX}${plain}${ANSI_RESET}`;
  }

  return { plain, ansi };
}

/**
 * Strips any control characters or ANSI sequences except safe SGR color sequences (`\x1b[...m`)
 * and newlines so untrusted uploaded frames cannot inject terminal OSC/title/clipboard attacks.
 */
export function sanitizeAnsiFrame(input: string): string {
  const safeSgrRegex = /\x1b\[[0-9;]{0,24}m/g;
  const tokens: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = safeSgrRegex.exec(input)) !== null) {
    tokens.push(stripControlChars(input.slice(lastIndex, match.index)));
    tokens.push(match[0]);
    lastIndex = safeSgrRegex.lastIndex;
  }
  tokens.push(stripControlChars(input.slice(lastIndex)));
  return tokens.join('');
}

export function stripControlChars(input: string): string {
  // Preserve printable chars, Unicode block symbols, and newline (\n); remove ESC, BEL, CR, etc.
  return input.replace(/[\x00-\x09\x0b-\x1f\x7f]/g, '');
}

export function sanitizeTitle(input: string): string {
  const cleaned = stripControlChars(input).replace(/\s+/g, ' ').trim();
  return (cleaned || 'Untitled ASCII Reel').slice(0, LIMITS.maxTitleLength);
}

export function isValidReelId(id: string): boolean {
  return /^[a-z0-9]{4,16}$/.test(id);
}

export function estimateReelBytes(frames: AsciiFrame[]): number {
  let bytes = 0;
  for (const frame of frames) {
    bytes += frame.ansi.length + frame.plain.length;
  }
  return bytes;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0.0s';
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function renderFrameForMode(
  frame: AsciiFrame,
  mode: ColorMode | 'auto',
): string {
  if (mode === 'mono') return frame.plain;
  if (mode === 'phosphor') return `${PHOSPHOR_PREFIX}${frame.plain}${ANSI_RESET}`;
  if (mode === 'amber') return `${AMBER_PREFIX}${frame.plain}${ANSI_RESET}`;
  return frame.ansi;
}

export interface ParsedAnsiSpan {
  text: string;
  color?: string;
}

/**
 * Parses safe ANSI SGR foreground color codes into React-friendly spans for accurate browser preview
 * without ever using dangerouslySetInnerHTML.
 */
export function parseAnsiLine(line: string): ParsedAnsiSpan[] {
  const spans: ParsedAnsiSpan[] = [];
  const regex = /\x1b\[([0-9;]*)m/g;
  let lastIndex = 0;
  let currentColor: string | undefined;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ text: line.slice(lastIndex, match.index), color: currentColor });
    }
    const codeStr = match[1];
    if (codeStr === '' || codeStr === '0') {
      currentColor = undefined;
    } else {
      const parts = codeStr.split(';').map((n) => parseInt(n, 10));
      if (parts[0] === 38 && parts[1] === 2 && parts.length >= 5) {
        const r = Math.max(0, Math.min(255, parts[2] || 0));
        const g = Math.max(0, Math.min(255, parts[3] || 0));
        const b = Math.max(0, Math.min(255, parts[4] || 0));
        currentColor = `rgb(${r}, ${g}, ${b})`;
      } else if (parts[0] === 38 && parts[1] === 5 && parts.length >= 3) {
        currentColor = ansi256ToHex(parts[2] || 0);
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    spans.push({ text: line.slice(lastIndex), color: currentColor });
  }
  return spans;
}

export function ansi256ToHex(code: number): string {
  const c = Math.max(0, Math.min(255, Math.round(code)));
  const basic = [
    '#000000', '#cd0000', '#00cd00', '#cdcd00', '#0000ee', '#cd00cd', '#00cdcd', '#e5e5e5',
    '#7f7f7f', '#ff0000', '#00ff00', '#ffff00', '#5c5cff', '#ff00ff', '#00ffff', '#ffffff',
  ];
  if (c < 16) return basic[c];
  if (c >= 232) {
    const v = 8 + (c - 232) * 10;
    const h = v.toString(16).padStart(2, '0');
    return `#${h}${h}${h}`;
  }
  const idx = c - 16;
  const levels = [0, 95, 135, 175, 215, 255];
  const r = levels[Math.floor(idx / 36)];
  const g = levels[Math.floor((idx % 36) / 6)];
  const b = levels[idx % 6];
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function validateReelPayload(raw: unknown): {
  ok: true;
  data: Omit<AsciiReel, 'id' | 'createdAt'>;
} | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const body = raw as Record<string, unknown>;
  const cols = Number(body.cols);
  const rows = Number(body.rows);
  const fps = Number(body.fps);
  const colorMode = String(body.colorMode || 'truecolor') as ColorMode;
  const charset = String(body.charset || 'classic') as CharsetId;

  const validColorModes: ColorMode[] = ['mono', 'phosphor', 'amber', 'ansi256', 'truecolor'];
  const validCharsets: CharsetId[] = ['classic', 'detailed', 'blocks', 'minimal', 'binary'];

  if (!Number.isInteger(cols) || cols < LIMITS.minCols || cols > LIMITS.maxCols) {
    return { ok: false, error: `Columns must be between ${LIMITS.minCols} and ${LIMITS.maxCols}.` };
  }
  if (!Number.isInteger(rows) || rows < LIMITS.minRows || rows > LIMITS.maxRows) {
    return { ok: false, error: `Rows must be between ${LIMITS.minRows} and ${LIMITS.maxRows}.` };
  }
  if (!Number.isInteger(fps) || fps < LIMITS.minFps || fps > LIMITS.maxFps) {
    return { ok: false, error: `FPS must be between ${LIMITS.minFps} and ${LIMITS.maxFps}.` };
  }
  if (!validColorModes.includes(colorMode)) {
    return { ok: false, error: 'Invalid color mode.' };
  }
  if (!validCharsets.includes(charset)) {
    return { ok: false, error: 'Invalid character set.' };
  }
  if (!Array.isArray(body.frames) || body.frames.length === 0) {
    return { ok: false, error: 'At least one ASCII frame is required.' };
  }
  if (body.frames.length > LIMITS.maxFrames) {
    return { ok: false, error: `Maximum ${LIMITS.maxFrames} frames allowed per reel.` };
  }

  const sanitizedFrames: AsciiFrame[] = [];
  for (let i = 0; i < body.frames.length; i++) {
    const f = body.frames[i] as Record<string, unknown>;
    if (!f || typeof f.plain !== 'string') {
      return { ok: false, error: `Frame ${i + 1} is malformed.` };
    }
    const plain = stripControlChars(f.plain);
    const ansiSource = typeof f.ansi === 'string' ? f.ansi : plain;
    const ansi = sanitizeAnsiFrame(ansiSource);
    sanitizedFrames.push({ plain, ansi });
  }

  return {
    ok: true,
    data: {
      title: sanitizeTitle(typeof body.title === 'string' ? body.title : 'Untitled Reel'),
      cols,
      rows,
      fps,
      colorMode,
      charset,
      frames: sanitizedFrames,
    },
  };
}
