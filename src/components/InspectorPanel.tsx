import { RotateCcw, Upload } from 'lucide-react';
import {
  CHARSET_OPTIONS,
  COLOR_MODE_OPTIONS,
  type ConversionSettings,
  LIMITS,
} from '../utils/asciiTypes';
import { PROCEDURAL_EXAMPLES, type ProceduralExampleMeta } from '../utils/proceduralExamples';

export interface InspectorPanelProps {
  settings: ConversionSettings;
  onChange: (patch: Partial<ConversionSettings>) => void;
  onReset: () => void;
  sourceKind: 'example' | 'video' | 'remote';
  activeExampleId: ProceduralExampleMeta['id'] | 'sample' | null;
  videoDuration: number;
  trimStart: number;
  trimEnd: number;
  onTrimChange: (start: number, end: number) => void;
  onSelectExample: (id: ProceduralExampleMeta['id']) => void;
  onSelectSample: () => void;
  onUploadClick: () => void;
  isConverting: boolean;
}

export function InspectorPanel({
  settings,
  onChange,
  onReset,
  sourceKind,
  activeExampleId,
  videoDuration,
  trimStart,
  trimEnd,
  onTrimChange,
  onSelectExample,
  onSelectSample,
  onUploadClick,
  isConverting,
}: InspectorPanelProps) {
  return (
    <aside
      aria-label="ASCII conversion settings"
      className="rounded-xl border border-[#232832] bg-[#14171C] p-5 flex flex-col gap-6 h-fit"
    >
      {/* Source Section */}
      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#E8EAEE]">Source</h2>
          <button
            type="button"
            onClick={onUploadClick}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#22C55E] hover:text-[#4ADE80] transition-colors cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sourceKind === 'video' ? 'Replace video' : 'Upload file'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onSelectSample}
          className={`mt-3 w-full rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
            activeExampleId === 'sample'
              ? 'border-[#22C55E]/70 bg-[#1B1F27] text-[#E8EAEE]'
              : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
          }`}
        >
          Example video: Hillside Walk
        </button>

        <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg bg-[#0D0F12] p-1">
          {PROCEDURAL_EXAMPLES.map((ex) => {
            const active = sourceKind === 'example' && activeExampleId === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => onSelectExample(ex.id)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  active
                    ? 'bg-[#1B1F27] text-[#E8EAEE]'
                    : 'text-[#949EAD] hover:text-[#E8EAEE]'
                }`}
              >
                {ex.title.split(' ')[0]}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#232832]" />

      {/* Dimensions & Timing */}
      <div className="flex flex-col gap-4">
        <h2 className="font-display text-sm font-semibold text-[#E8EAEE]">
          Resolution & Timing
        </h2>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="cols-slider" className="text-[#949EAD]">
              Width (columns)
            </label>
            <span className="font-mono tabular-nums text-[#E8EAEE]">{settings.cols}</span>
          </div>
          <input
            id="cols-slider"
            type="range"
            min={LIMITS.minCols}
            max={LIMITS.maxCols}
            step={2}
            value={settings.cols}
            disabled={isConverting}
            onChange={(e) => onChange({ cols: Number(e.target.value) })}
            className="studio-slider w-full"
          />
          <div className="mt-1 flex justify-between text-[11px] font-mono tabular-nums text-[#647082]">
            <span>{LIMITS.minCols}</span>
            <span>80 standard</span>
            <span>{LIMITS.maxCols}</span>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="fps-slider" className="text-[#949EAD]">
              Frame rate
            </label>
            <span className="font-mono tabular-nums text-[#E8EAEE]">{settings.fps} fps</span>
          </div>
          <input
            id="fps-slider"
            type="range"
            min={LIMITS.minFps}
            max={LIMITS.maxFps}
            step={1}
            value={settings.fps}
            disabled={isConverting}
            onChange={(e) => onChange({ fps: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        {sourceKind === 'video' && videoDuration > 0.5 && (
          <div className="flex flex-col gap-3 pt-1">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="trim-start" className="text-[#949EAD]">
                  Trim start
                </label>
                <span className="font-mono tabular-nums text-[#E8EAEE]">{trimStart.toFixed(1)}s</span>
              </div>
              <input
                id="trim-start"
                type="range"
                min={0}
                max={Math.max(0.1, trimEnd - 0.5)}
                step={0.1}
                value={trimStart}
                disabled={isConverting}
                onChange={(e) => onTrimChange(Number(e.target.value), trimEnd)}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="trim-end" className="text-[#949EAD]">
                  Trim end
                </label>
                <span className="font-mono tabular-nums text-[#E8EAEE]">
                  {trimEnd.toFixed(1)}s / {videoDuration.toFixed(1)}s
                </span>
              </div>
              <input
                id="trim-end"
                type="range"
                min={Math.min(videoDuration, trimStart + 0.5)}
                max={videoDuration}
                step={0.1}
                value={trimEnd}
                disabled={isConverting}
                onChange={(e) => onTrimChange(trimStart, Number(e.target.value))}
                className="studio-slider w-full"
              />
            </div>
          </div>
        )}
      </div>

      <hr className="border-[#232832]" />

      {/* Look & Color */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[#E8EAEE]">Look & Color</h2>
          <button
            type="button"
            onClick={onReset}
            aria-label="Reset look settings to defaults"
            className="inline-flex items-center gap-1 text-xs text-[#949EAD] hover:text-[#E8EAEE] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div>
          <label htmlFor="charset-select" className="mb-1.5 block text-xs text-[#949EAD]">
            Character ramp
          </label>
          <select
            id="charset-select"
            value={settings.charset}
            onChange={(e) => onChange({ charset: e.target.value as ConversionSettings['charset'] })}
            className="w-full rounded-lg border border-[#232832] bg-[#0D0F12] px-3 py-2 text-sm text-[#E8EAEE] outline-none focus:border-[#22C55E] cursor-pointer"
          >
            {CHARSET_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} — {opt.chars.slice(0, 12)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-2 block text-xs text-[#949EAD]">Color mode</span>
          <div className="grid grid-cols-1 gap-1.5">
            {COLOR_MODE_OPTIONS.map((mode) => {
              const active = settings.colorMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChange({ colorMode: mode.id })}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                    active
                      ? 'border-[#22C55E]/70 bg-[#1B1F27] text-[#E8EAEE]'
                      : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span
                      aria-hidden="true"
                      className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: mode.swatch }}
                    />
                    <span>{mode.label}</span>
                  </span>
                  <span className="text-[11px] text-[#647082] truncate ml-2">
                    {mode.id === 'mono'
                      ? 'Any terminal'
                      : mode.id === 'truecolor'
                        ? '24-bit RGB'
                        : mode.id === 'ansi256'
                          ? '8-bit ANSI'
                          : 'Single hue'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="contrast-slider" className="text-[#949EAD]">
              Contrast
            </label>
            <span className="font-mono tabular-nums text-[#E8EAEE]">
              {settings.contrast > 0 ? `+${settings.contrast}` : settings.contrast}
            </span>
          </div>
          <input
            id="contrast-slider"
            type="range"
            min={-60}
            max={80}
            step={2}
            value={settings.contrast}
            onChange={(e) => onChange({ contrast: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label htmlFor="brightness-slider" className="text-[#949EAD]">
              Brightness
            </label>
            <span className="font-mono tabular-nums text-[#E8EAEE]">
              {settings.brightness > 0 ? `+${settings.brightness}` : settings.brightness}
            </span>
          </div>
          <input
            id="brightness-slider"
            type="range"
            min={-60}
            max={60}
            step={2}
            value={settings.brightness}
            onChange={(e) => onChange({ brightness: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            aria-pressed={settings.invert}
            onClick={() => onChange({ invert: !settings.invert })}
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              settings.invert
                ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#E8EAEE]'
                : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
            }`}
          >
            Invert tones
          </button>
          <button
            type="button"
            aria-pressed={settings.dither}
            onClick={() => onChange({ dither: !settings.dither })}
            className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
              settings.dither
                ? 'border-[#22C55E] bg-[#22C55E]/10 text-[#E8EAEE]'
                : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
            }`}
          >
            Dithering
          </button>
        </div>
      </div>
    </aside>
  );
}
