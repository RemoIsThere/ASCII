import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, Repeat, SkipBack, SkipForward } from 'lucide-react';
import { Header } from './components/Header';
import { AsciiViewport } from './components/AsciiViewport';
import { CommandBar } from './components/CommandBar';
import { InspectorPanel } from './components/InspectorPanel';
import { ExamplesSection } from './components/ExamplesSection';
import { CommandsAndExport } from './components/CommandsAndExport';
import {
  type AsciiReel,
  type CompareMode,
  type ConversionSettings,
  DEFAULT_SETTINGS,
  type ReelSummary,
  SAMPLE_REEL_JSON_URL,
  SAMPLE_VIDEO_META,
  SAMPLE_VIDEO_URL,
} from './utils/asciiTypes';
import {
  estimateReelBytes,
  formatBytes,
  formatDuration,
} from './utils/asciiEngine';
import {
  PROCEDURAL_EXAMPLES,
  type ProceduralExampleMeta,
  renderProceduralRgba,
} from './utils/proceduralExamples';
import {
  type DecodedVideoInfo,
  extractVideoFrames,
  loadVideoMetadata,
  restyleRgbaFrames,
  type SampledRgbaFrame,
} from './utils/videoDecoder';
import {
  generatePlainTextFrames,
  generatePowerShellScript,
  generatePythonScript,
  generateShellScript,
  slugifyFilename,
} from './utils/scriptGenerators';

const COMPARE_MODES: Array<{ id: CompareMode; label: string }> = [
  { id: 'ascii', label: 'ASCII' },
  { id: 'split', label: 'Split' },
  { id: 'side-by-side', label: 'Side by side' },
  { id: 'original', label: 'Original' },
];

const SPEEDS = [0.5, 1, 1.5, 2] as const;

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const videoInfoRef = useRef<DecodedVideoInfo | null>(null);

  const [activeSection, setActiveSection] = useState<'studio' | 'examples' | 'commands' | 'export'>('studio');
  const [settings, setSettings] = useState<ConversionSettings>(DEFAULT_SETTINGS);
  const [sourceKind, setSourceKind] = useState<'example' | 'video' | 'remote'>('example');
  const [activeExampleId, setActiveExampleId] = useState<ProceduralExampleMeta['id'] | 'sample' | null>('sample');
  const [reelTitle, setReelTitle] = useState<string>(SAMPLE_VIDEO_META.title);
  const [publishedId, setPublishedId] = useState<string | null>('sample');
  const [isPublished, setIsPublished] = useState(true);

  const [videoInfo, setVideoInfo] = useState<DecodedVideoInfo | null>(null);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(8);

  const [rgbaFrames, setRgbaFrames] = useState<SampledRgbaFrame[]>([]);
  const [activeReel, setActiveReel] = useState<AsciiReel | null>(null);
  const [currentFrameIdx, setCurrentFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [loopPlayback, setLoopPlayback] = useState(true);
  const [loopStream, setLoopStream] = useState(true);
  const [speed, setSpeed] = useState<number>(1);
  const [compareMode, setCompareMode] = useState<CompareMode>('ascii');

  const [isConverting, setIsConverting] = useState(false);
  const [conversionProgress, setConversionProgress] = useState(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [recentReels, setRecentReels] = useState<ReelSummary[]>([]);

  const baseUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'http://localhost:3000';
    return window.location.origin;
  }, []);

  const refreshRecentReels = useCallback(async () => {
    try {
      const res = await fetch('/api/reels');
      if (!res.ok) return;
      const data = (await res.json()) as { reels: ReelSummary[] };
      if (Array.isArray(data.reels)) {
        setRecentReels(data.reels);
      }
    } catch {
      // Ignore offline fetch failure
    }
  }, []);

  // Build procedural RGBA buffer for live instant restyling & split comparison
  const loadExample = useCallback(
    (exampleId: ProceduralExampleMeta['id'], applyPresetDefaults = true) => {
      abortRef.current?.abort();
      setUploadError(null);
      setPublishError(null);
      const meta = PROCEDURAL_EXAMPLES.find((e) => e.id === exampleId) || PROCEDURAL_EXAMPLES[0];
      const nextSettings = applyPresetDefaults ? meta.defaultSettings : settings;

      const cols = nextSettings.cols;
      const rows = Math.max(12, Math.min(48, Math.round((meta.rows / meta.cols) * cols)));
      const sampled: SampledRgbaFrame[] = [];
      for (let i = 0; i < meta.frameCount; i++) {
        sampled.push({
          rgba: renderProceduralRgba(meta.id, i, meta.frameCount, cols, rows),
          cols,
          rows,
        });
      }
      const asciiFrames = restyleRgbaFrames(sampled, nextSettings);

      setSourceKind('example');
      setActiveExampleId(meta.id);
      setReelTitle(meta.title);
      setSettings(nextSettings);
      setRgbaFrames(sampled);
      setActiveReel({
        id: meta.id,
        title: meta.title,
        cols,
        rows,
        fps: nextSettings.fps,
        colorMode: nextSettings.colorMode,
        charset: nextSettings.charset,
        frames: asciiFrames,
        createdAt: new Date().toISOString(),
        isExample: true,
      });
      setPublishedId(meta.id);
      setIsPublished(applyPresetDefaults);
      setCurrentFrameIdx(0);
      setIsPlaying(true);
    },
    [settings],
  );

  const revokeBlobUrl = (info: DecodedVideoInfo | null) => {
    if (info?.objectUrl && info.objectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(info.objectUrl);
    }
  };

  // Load the attached example video with instant pre-converted ASCII frames + live MP4 source
  const loadSampleVideo = useCallback(async () => {
    abortRef.current?.abort();
    setUploadError(null);
    setPublishError(null);

    const sampleSettings: ConversionSettings = {
      cols: SAMPLE_VIDEO_META.cols,
      fps: SAMPLE_VIDEO_META.fps,
      charset: 'classic',
      colorMode: 'truecolor',
      brightness: 4,
      contrast: 18,
      invert: false,
      dither: false,
    };
    const sampleInfo: DecodedVideoInfo = {
      name: SAMPLE_VIDEO_META.title,
      duration: SAMPLE_VIDEO_META.duration,
      width: SAMPLE_VIDEO_META.width,
      height: SAMPLE_VIDEO_META.height,
      objectUrl: SAMPLE_VIDEO_URL,
    };

    revokeBlobUrl(videoInfoRef.current);
    videoInfoRef.current = sampleInfo;
    setVideoInfo(sampleInfo);
    setTrimStart(0);
    setTrimEnd(SAMPLE_VIDEO_META.duration);
    setSourceKind('video');
    setActiveExampleId('sample');
    setReelTitle(SAMPLE_VIDEO_META.title);
    setSettings(sampleSettings);
    setRgbaFrames([]);
    setCurrentFrameIdx(0);
    setPublishedId('sample');
    setIsPublished(true);
    setIsPlaying(true);

    try {
      const res = await fetch(SAMPLE_REEL_JSON_URL);
      if (res.ok) {
        const data = (await res.json()) as AsciiReel;
        if (data && Array.isArray(data.frames) && data.frames.length > 0) {
          setActiveReel({ ...data, id: 'sample', isExample: true });
          return;
        }
      }
    } catch {
      // Fallback to direct browser decoding if JSON unavailable
    }
    await convertVideoWithSettings(sampleInfo, 0, SAMPLE_VIDEO_META.duration, sampleSettings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load a published reel from the server (for /r/:id deep links or recent reels list)
  const loadReelById = useCallback(async (id: string) => {
    abortRef.current?.abort();
    setUploadError(null);
    setPublishError(null);
    try {
      const res = await fetch(`/api/reels/${encodeURIComponent(id)}`);
      if (!res.ok) {
        setUploadError('Could not find that published ASCII reel.');
        return;
      }
      const data = (await res.json()) as { reel: AsciiReel };
      const reel = data.reel;
      if (reel.id === 'sample') {
        await loadSampleVideo();
        setActiveSection('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (reel.isExample && (reel.id === 'torus' || reel.id === 'tunnel' || reel.id === 'orbit')) {
        loadExample(reel.id, true);
        setActiveSection('studio');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setSourceKind('remote');
      setActiveExampleId(null);
      setReelTitle(reel.title);
      setSettings((prev) => ({
        ...prev,
        cols: reel.cols,
        fps: reel.fps,
        charset: reel.charset,
        colorMode: reel.colorMode,
      }));
      setRgbaFrames([]);
      setActiveReel(reel);
      setPublishedId(reel.id);
      setIsPublished(true);
      setCurrentFrameIdx(0);
      setIsPlaying(true);
      setCompareMode('ascii');
      setActiveSection('studio');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setUploadError('Failed to load reel from server.');
    }
  }, [loadExample, loadSampleVideo]);

  // Initial mount: check URL for /r/:id deep link, otherwise load the attached example video
  useEffect(() => {
    refreshRecentReels();
    const match = window.location.pathname.match(/^\/r\/([a-z0-9]{4,16})$/i);
    if (match) {
      void loadReelById(match[1].toLowerCase());
    } else {
      void loadSampleVideo();
    }
    return () => {
      abortRef.current?.abort();
      revokeBlobUrl(videoInfoRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-run video extraction when structural parameters (cols, fps, trim) change on an uploaded video
  const convertVideoWithSettings = useCallback(
    async (
      info: DecodedVideoInfo,
      start: number,
      end: number,
      nextSettings: ConversionSettings,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsConverting(true);
      setConversionProgress(0);
      setUploadError(null);
      setPublishError(null);

      try {
        const result = await extractVideoFrames({
          objectUrl: info.objectUrl,
          sourceWidth: info.width,
          sourceHeight: info.height,
          trimStart: start,
          trimEnd: end,
          settings: nextSettings,
          onProgress: (p) => setConversionProgress(p),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;

        setRgbaFrames(result.rgbaFrames);
        setActiveReel({
          id: 'draft',
          title: info.name,
          cols: result.cols,
          rows: result.rows,
          fps: nextSettings.fps,
          colorMode: nextSettings.colorMode,
          charset: nextSettings.charset,
          frames: result.asciiFrames,
          createdAt: new Date().toISOString(),
        });
        setIsPublished(false);
        setPublishedId(null);
        setCurrentFrameIdx(0);
        setIsPlaying(true);
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
        setUploadError(err instanceof Error ? err.message : 'Video conversion failed.');
      } finally {
        if (abortRef.current === controller) {
          setIsConverting(false);
        }
      }
    },
    [],
  );

  const handleVideoFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('video/')) {
        setUploadError('Please select a valid video file (MP4, WebM, or MOV).');
        return;
      }
      setUploadError(null);
      try {
        const info = await loadVideoMetadata(file);
        revokeBlobUrl(videoInfoRef.current);
        videoInfoRef.current = info;
        setVideoInfo(info);
        setSourceKind('video');
        setActiveExampleId(null);
        setReelTitle(info.name);
        const defaultEnd = Math.min(info.duration, 10);
        setTrimStart(0);
        setTrimEnd(defaultEnd);
        const smartCols = info.height > info.width ? 48 : settings.cols;
        const smartSettings: ConversionSettings = { ...settings, cols: smartCols };
        if (smartCols !== settings.cols) setSettings(smartSettings);
        await convertVideoWithSettings(info, 0, defaultEnd, smartSettings);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Could not open video.');
      }
    },
    [convertVideoWithSettings, settings],
  );

  const handleSettingsChange = useCallback(
    (patch: Partial<ConversionSettings>) => {
      const next: ConversionSettings = { ...settings, ...patch };
      setSettings(next);

      const dimsChanged =
        (patch.cols !== undefined && patch.cols !== settings.cols) ||
        (patch.fps !== undefined && patch.fps !== settings.fps);

      if (sourceKind === 'example' && activeExampleId && activeExampleId !== 'sample') {
        if (dimsChanged) {
          const meta = PROCEDURAL_EXAMPLES.find((e) => e.id === activeExampleId) || PROCEDURAL_EXAMPLES[0];
          const cols = next.cols;
          const rows = Math.max(12, Math.min(48, Math.round((meta.rows / meta.cols) * cols)));
          const sampled: SampledRgbaFrame[] = [];
          for (let i = 0; i < meta.frameCount; i++) {
            sampled.push({
              rgba: renderProceduralRgba(meta.id, i, meta.frameCount, cols, rows),
              cols,
              rows,
            });
          }
          setRgbaFrames(sampled);
          setActiveReel({
            id: 'draft',
            title: reelTitle,
            cols,
            rows,
            fps: next.fps,
            colorMode: next.colorMode,
            charset: next.charset,
            frames: restyleRgbaFrames(sampled, next),
            createdAt: new Date().toISOString(),
          });
          setIsPublished(false);
        } else if (rgbaFrames.length > 0 && activeReel) {
          setActiveReel({
            ...activeReel,
            colorMode: next.colorMode,
            charset: next.charset,
            frames: restyleRgbaFrames(rgbaFrames, next),
          });
          setIsPublished(false);
        }
      } else if (sourceKind === 'video' && videoInfo) {
        if (dimsChanged || rgbaFrames.length === 0) {
          void convertVideoWithSettings(videoInfo, trimStart, trimEnd, next);
        } else if (activeReel) {
          setActiveReel({
            ...activeReel,
            colorMode: next.colorMode,
            charset: next.charset,
            frames: restyleRgbaFrames(rgbaFrames, next),
          });
          setIsPublished(false);
        }
      }
    },
    [
      activeExampleId,
      activeReel,
      convertVideoWithSettings,
      reelTitle,
      rgbaFrames,
      settings,
      sourceKind,
      trimEnd,
      trimStart,
      videoInfo,
    ],
  );

  const handleTrimChange = useCallback(
    (start: number, end: number) => {
      setTrimStart(start);
      setTrimEnd(end);
      if (sourceKind === 'video' && videoInfo) {
        void convertVideoWithSettings(videoInfo, start, end, settings);
      }
    },
    [convertVideoWithSettings, settings, sourceKind, videoInfo],
  );

  const handlePublish = useCallback(async () => {
    if (!activeReel || activeReel.frames.length === 0) return;
    setIsPublishing(true);
    setPublishError(null);
    try {
      const res = await fetch('/api/reels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: reelTitle.trim() || activeReel.title,
          cols: activeReel.cols,
          rows: activeReel.rows,
          fps: activeReel.fps,
          colorMode: activeReel.colorMode,
          charset: activeReel.charset,
          frames: activeReel.frames,
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setPublishError(data.error || 'Could not publish reel. Try smaller dimensions.');
        return;
      }
      setPublishedId(data.id);
      setIsPublished(true);
      setActiveReel((prev) => (prev ? { ...prev, id: data.id!, title: reelTitle.trim() || prev.title } : prev));
      await refreshRecentReels();
    } catch {
      setPublishError('Network error while publishing ASCII reel.');
    } finally {
      setIsPublishing(false);
    }
  }, [activeReel, reelTitle, refreshRecentReels]);

  const handleDownload = useCallback(
    (format: 'sh' | 'ps1' | 'py' | 'txt') => {
      if (!activeReel) return;
      const reelToExport: AsciiReel = { ...activeReel, title: reelTitle.trim() || activeReel.title };
      const slug = slugifyFilename(reelToExport.title);
      if (format === 'sh') {
        downloadTextFile(`${slug}.sh`, generateShellScript(reelToExport));
      } else if (format === 'ps1') {
        downloadTextFile(`${slug}.ps1`, generatePowerShellScript(reelToExport));
      } else if (format === 'py') {
        downloadTextFile(`${slug}.py`, generatePythonScript(reelToExport));
      } else {
        downloadTextFile(`${slug}.txt`, generatePlainTextFrames(reelToExport));
      }
    },
    [activeReel, reelTitle],
  );

  // Smooth playback timer synced to FPS * speed
  useEffect(() => {
    if (!isPlaying || !activeReel || activeReel.frames.length <= 1 || isConverting) return;
    const ms = Math.max(20, Math.round(1000 / Math.max(1, activeReel.fps * speed)));
    const timer = window.setInterval(() => {
      setCurrentFrameIdx((prev) => {
        const next = prev + 1;
        if (next >= activeReel.frames.length) {
          if (loopPlayback) return 0;
          setIsPlaying(false);
          return prev;
        }
        return next;
      });
    }, ms);
    return () => window.clearInterval(timer);
  }, [activeReel, isConverting, isPlaying, loopPlayback, speed]);

  const totalFrames = activeReel?.frames.length || 0;
  const safeFrameIdx = totalFrames > 0 ? Math.min(currentFrameIdx, totalFrames - 1) : 0;
  const currentFrame = activeReel?.frames[safeFrameIdx] || null;
  const currentRgba = rgbaFrames[safeFrameIdx] || null;
  const durationSec = activeReel ? totalFrames / Math.max(1, activeReel.fps) : 0;
  const currentTimeSec = activeReel ? safeFrameIdx / Math.max(1, activeReel.fps) : 0;
  const approxBytes = useMemo(
    () => (activeReel ? estimateReelBytes(activeReel.frames) : 0),
    [activeReel],
  );

  const navigateTo = (section: 'studio' | 'examples' | 'commands' | 'export') => {
    setActiveSection(section);
    if (section === 'studio') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(section);
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#E8EAEE]">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        aria-label="Upload video file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleVideoFile(file);
          e.target.value = '';
        }}
      />

      <Header
        activeSection={activeSection}
        onNavigate={navigateTo}
        onUploadClick={() => fileInputRef.current?.click()}
      />

      <main className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Main Studio Workspace */}
        <section id="studio" className="pt-6 pb-12 sm:pt-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
            {/* Left Stage */}
            <div className="flex flex-col gap-4 min-w-0">
              {/* Stage Header: Editable title + unboxed metadata + compare control */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0 flex-1">
                  <label htmlFor="reel-title-input" className="sr-only">
                    Reel title
                  </label>
                  <input
                    id="reel-title-input"
                    type="text"
                    value={reelTitle}
                    onChange={(e) => {
                      setReelTitle(e.target.value);
                      if (
                        isPublished &&
                        publishedId !== 'sample' &&
                        publishedId !== 'torus' &&
                        publishedId !== 'tunnel' &&
                        publishedId !== 'orbit'
                      ) {
                        setIsPublished(false);
                      }
                    }}
                    maxLength={80}
                    className="w-full max-w-md bg-transparent font-display text-2xl font-bold tracking-tight text-[#E8EAEE] outline-none border-b border-transparent focus:border-[#22C55E] transition-colors truncate"
                  />
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#949EAD]">
                    <span>{activeReel ? `${activeReel.cols}×${activeReel.rows}` : '—'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeReel ? `${activeReel.fps} fps` : '—'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{totalFrames} frames</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(approxBytes)}</span>
                  </div>
                </div>

                {/* Compare segmented control */}
                <div
                  role="tablist"
                  aria-label="Preview mode"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#14171C] border border-[#232832] p-1 self-start sm:self-auto shrink-0"
                >
                  {COMPARE_MODES.map((m) => {
                    const active = compareMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setCompareMode(m.id);
                          if (
                            m.id !== 'ascii' &&
                            sourceKind === 'video' &&
                            videoInfo &&
                            rgbaFrames.length === 0 &&
                            !isConverting
                          ) {
                            void convertVideoWithSettings(videoInfo, trimStart, trimEnd, settings);
                          }
                        }}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-[#232832] text-[#E8EAEE]'
                            : 'text-[#949EAD] hover:text-[#E8EAEE]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {uploadError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-300"
                >
                  {uploadError}
                </div>
              )}

              {/* Primary ASCII Canvas Stage */}
              <AsciiViewport
                frame={currentFrame}
                rgba={currentRgba?.rgba || null}
                thumbDataUrl={currentRgba?.previewDataUrl || null}
                cols={activeReel?.cols || settings.cols}
                rows={activeReel?.rows || 26}
                colorMode={settings.colorMode}
                compareMode={compareMode}
                isPlaying={isPlaying}
                isConverting={isConverting}
                progress={conversionProgress}
                onFileDrop={handleVideoFile}
                onUploadClick={() => fileInputRef.current?.click()}
              />

              {/* Transport Controls */}
              <div className="flex flex-col gap-3 rounded-xl border border-[#232832] bg-[#14171C] px-4 py-3 sm:flex-row sm:items-center">
                <div className="flex items-center justify-between gap-2 sm:justify-start shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous frame"
                      disabled={totalFrames === 0}
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentFrameIdx((prev) => (prev - 1 + totalFrames) % Math.max(1, totalFrames));
                      }}
                      className="rounded-lg p-2 text-[#949EAD] transition-colors hover:bg-[#1B1F27] hover:text-[#E8EAEE] disabled:opacity-40 cursor-pointer"
                    >
                      <SkipBack className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                      disabled={totalFrames === 0}
                      onClick={() => setIsPlaying((p) => !p)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#E8EAEE] text-[#0D0F12] transition-colors hover:bg-white disabled:opacity-40 cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="h-4 w-4 fill-current ml-0.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      aria-label="Next frame"
                      disabled={totalFrames === 0}
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentFrameIdx((prev) => (prev + 1) % Math.max(1, totalFrames));
                      }}
                      className="rounded-lg p-2 text-[#949EAD] transition-colors hover:bg-[#1B1F27] hover:text-[#E8EAEE] disabled:opacity-40 cursor-pointer"
                    >
                      <SkipForward className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Mobile speed & loop mirrored right */}
                  <div className="flex items-center gap-1.5 sm:hidden">
                    <button
                      type="button"
                      aria-label="Cycle playback speed"
                      onClick={() => {
                        const idx = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
                        setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
                      }}
                      className="rounded-lg border border-[#232832] bg-[#0D0F12] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#E8EAEE] hover:bg-[#1B1F27] transition-colors cursor-pointer"
                    >
                      {speed}×
                    </button>
                    <button
                      type="button"
                      aria-label="Toggle loop playback"
                      aria-pressed={loopPlayback}
                      onClick={() => setLoopPlayback((l) => !l)}
                      className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                        loopPlayback
                          ? 'border-[#22C55E]/70 bg-[#22C55E]/10 text-[#22C55E]'
                          : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
                      }`}
                    >
                      <Repeat className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Scrubber */}
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <span className="font-mono text-xs tabular-nums text-[#949EAD] shrink-0 w-10 text-right">
                    {currentTimeSec.toFixed(1)}s
                  </span>
                  <label htmlFor="timeline-scrubber" className="sr-only">
                    Timeline frame scrubber
                  </label>
                  <input
                    id="timeline-scrubber"
                    type="range"
                    min={0}
                    max={Math.max(0, totalFrames - 1)}
                    value={safeFrameIdx}
                    disabled={totalFrames <= 1}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setCurrentFrameIdx(Number(e.target.value));
                    }}
                    className="studio-slider flex-1"
                  />
                  <span className="font-mono text-xs tabular-nums text-[#647082] shrink-0 w-14 text-right">
                    {totalFrames > 0 ? `${safeFrameIdx + 1}/${totalFrames}` : '0/0'}
                  </span>
                </div>

                {/* Desktop Speed & Loop */}
                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Cycle playback speed"
                    onClick={() => {
                      const idx = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
                      setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
                    }}
                    className="rounded-lg border border-[#232832] bg-[#0D0F12] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#E8EAEE] hover:bg-[#1B1F27] transition-colors cursor-pointer"
                  >
                    {speed}×
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle loop playback"
                    aria-pressed={loopPlayback}
                    onClick={() => setLoopPlayback((l) => !l)}
                    className={`rounded-lg border p-1.5 transition-colors cursor-pointer ${
                      loopPlayback
                        ? 'border-[#22C55E]/70 bg-[#22C55E]/10 text-[#22C55E]'
                        : 'border-[#232832] bg-[#0D0F12] text-[#949EAD] hover:text-[#E8EAEE]'
                    }`}
                  >
                    <Repeat className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Zero-Install Cross-Platform One-Command Bar */}
              <CommandBar
                baseUrl={baseUrl}
                reelId={publishedId}
                isPublished={isPublished}
                isPublishing={isPublishing}
                hasReel={Boolean(activeReel && activeReel.frames.length > 0)}
                publishError={publishError}
                loopStream={loopStream}
                onLoopStreamChange={setLoopStream}
                onPublish={handlePublish}
                onDownload={handleDownload}
              />
            </div>

            {/* Right Inspector */}
            <InspectorPanel
              settings={settings}
              onChange={handleSettingsChange}
              onReset={() =>
                handleSettingsChange({
                  brightness: DEFAULT_SETTINGS.brightness,
                  contrast: DEFAULT_SETTINGS.contrast,
                  invert: DEFAULT_SETTINGS.invert,
                  dither: DEFAULT_SETTINGS.dither,
                  charset: DEFAULT_SETTINGS.charset,
                })
              }
              sourceKind={sourceKind}
              activeExampleId={activeExampleId}
              videoDuration={videoInfo?.duration || 0}
              trimStart={trimStart}
              trimEnd={trimEnd}
              onTrimChange={handleTrimChange}
              onSelectExample={(id) => loadExample(id, true)}
              onSelectSample={() => void loadSampleVideo()}
              onUploadClick={() => fileInputRef.current?.click()}
              isConverting={isConverting}
            />
          </div>
        </section>

        <ExamplesSection
          baseUrl={baseUrl}
          activeExampleId={activeExampleId}
          onSelectExample={(id) => {
            loadExample(id, true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectSample={() => {
            void loadSampleVideo();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onUploadClick={() => fileInputRef.current?.click()}
        />

        <CommandsAndExport
          baseUrl={baseUrl}
          activeReel={activeReel}
          activeReelId={publishedId || 'sample'}
          isPublished={isPublished}
          recentReels={recentReels}
          onLoadReelById={loadReelById}
          onDownload={handleDownload}
        />
      </main>

      <footer className="border-t border-[#232832] py-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-3 px-4 text-xs text-[#647082] sm:flex-row sm:px-6 lg:px-8">
          <span className="font-display font-semibold text-[#949EAD]">GlyphCast</span>
          <span>Browser-side video conversion · Zero-install terminal streaming for Windows, macOS, and Linux</span>
        </div>
      </footer>
    </div>
  );
}
