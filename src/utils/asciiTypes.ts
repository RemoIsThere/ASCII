export type CharsetId = 'classic' | 'detailed' | 'blocks' | 'minimal' | 'binary';

export type ColorMode = 'mono' | 'phosphor' | 'amber' | 'ansi256' | 'truecolor';

export type CompareMode = 'ascii' | 'split' | 'side-by-side' | 'original';

export type PlatformId = 'unix' | 'cmd' | 'powershell' | 'offline';

export interface CharsetOption {
  id: CharsetId;
  label: string;
  chars: string;
  description: string;
}

export interface ColorModeOption {
  id: ColorMode;
  label: string;
  swatch: string;
  description: string;
}

export interface ConversionSettings {
  cols: number;
  fps: number;
  charset: CharsetId;
  colorMode: ColorMode;
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  invert: boolean;
  dither: boolean;
}

export interface AsciiFrame {
  /** Plain text lines without ANSI escape codes (used for mono & preview fallback) */
  plain: string;
  /** Terminal-ready ANSI string matching the selected color mode */
  ansi: string;
}

export interface AsciiReel {
  id: string;
  title: string;
  cols: number;
  rows: number;
  fps: number;
  colorMode: ColorMode;
  charset: CharsetId;
  frames: AsciiFrame[];
  createdAt: string;
  isExample?: boolean;
  sourceLabel?: string;
}

export interface ReelSummary {
  id: string;
  title: string;
  cols: number;
  rows: number;
  fps: number;
  frameCount: number;
  durationSec: number;
  colorMode: ColorMode;
  charset: CharsetId;
  byteSize: number;
  createdAt: string;
  isExample?: boolean;
}

export const CHARSET_OPTIONS: CharsetOption[] = [
  {
    id: 'classic',
    label: 'Classic',
    chars: ' .:-=+*#%@',
    description: 'Balanced 10-step ramp for crisp terminal legibility',
  },
  {
    id: 'detailed',
    label: 'Detailed',
    chars: " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$",
    description: 'High-density 70-step ramp for fine gradients',
  },
  {
    id: 'blocks',
    label: 'Blocks',
    chars: ' ░▒▓█',
    description: 'Solid Unicode shade blocks for bold silhouettes',
  },
  {
    id: 'minimal',
    label: 'Minimal',
    chars: ' .oO@',
    description: 'Clean high-contrast 5-step graphic look',
  },
  {
    id: 'binary',
    label: 'Binary',
    chars: ' 01',
    description: 'Two-tone 0/1 matrix aesthetic',
  },
];

export const COLOR_MODE_OPTIONS: ColorModeOption[] = [
  {
    id: 'truecolor',
    label: 'TrueColor',
    swatch: '#38BDF8',
    description: '24-bit RGB ANSI (modern terminals)',
  },
  {
    id: 'phosphor',
    label: 'Phosphor',
    swatch: '#22C55E',
    description: 'Classic green CRT monochrome',
  },
  {
    id: 'amber',
    label: 'Amber',
    swatch: '#F59E0B',
    description: 'Warm amber terminal monochrome',
  },
  {
    id: 'ansi256',
    label: '256-Color',
    swatch: '#A78BFA',
    description: 'Broad terminal color compatibility',
  },
  {
    id: 'mono',
    label: 'Plain Text',
    swatch: '#E8EAEE',
    description: 'Zero escape codes, runs anywhere',
  },
];

export const LIMITS = {
  minCols: 32,
  maxCols: 140,
  minRows: 8,
  maxRows: 90,
  minFps: 4,
  maxFps: 24,
  maxFrames: 720,
  maxTitleLength: 80,
  maxPayloadBytes: 14 * 1024 * 1024,
  charAspect: 0.48,
} as const;

export const DEFAULT_SETTINGS: ConversionSettings = {
  cols: 84,
  fps: 12,
  charset: 'classic',
  colorMode: 'truecolor',
  brightness: 0,
  contrast: 16,
  invert: false,
  dither: false,
};

export const SAMPLE_VIDEO_URL = '/assets/aistudio/WhatsApp_Video_2026-12-22_at_10.38.43_PM_20ff9450.mp4';
export const SAMPLE_REEL_JSON_URL = '/assets/sample-reel.json';

export const SAMPLE_VIDEO_META = {
  id: 'sample',
  title: 'Hillside Walk',
  tagline: 'Portrait video clip converted into truecolor ASCII',
  duration: 11.17,
  width: 576,
  height: 1024,
  cols: 48,
  rows: 36,
  fps: 6,
  frameCount: 67,
} as const;
