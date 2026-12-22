import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Play } from 'lucide-react';
import { AsciiViewport } from './AsciiViewport';
import { buildProceduralReel, PROCEDURAL_EXAMPLES, type ProceduralExampleMeta } from '../utils/proceduralExamples';
import { getUnixCommand } from '../utils/scriptGenerators';
import { formatDuration } from '../utils/asciiEngine';

export interface ExamplesSectionProps {
  baseUrl: string;
  activeExampleId: ProceduralExampleMeta['id'] | null;
  onSelectExample: (id: ProceduralExampleMeta['id']) => void;
  onUploadClick: () => void;
}

export function ExamplesSection({
  baseUrl,
  activeExampleId,
  onSelectExample,
  onUploadClick,
}: ExamplesSectionProps) {
  const [frameTick, setFrameTick] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const builtReels = useMemo(
    () =>
      PROCEDURAL_EXAMPLES.map((meta) =>
        buildProceduralReel(meta.id, { cols: 60, fps: 10 }),
      ),
    [],
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setFrameTick((t) => t + 1);
    }, 125);
    return () => window.clearInterval(id);
  }, []);

  const handleCopyCommand = async (exampleId: string) => {
    const cmd = getUnixCommand({ baseUrl, reelId: exampleId });
    try {
      await navigator.clipboard.writeText(cmd);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = cmd;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(exampleId);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <section
      id="examples"
      className="scroll-mt-20 border-t border-[#232832] py-14"
    >
      <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#E8EAEE] [text-wrap:balance]">
            Ready-to-run terminal examples
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-[#949EAD]">
            Each preset is live right now. Load one into the studio to customize its look, or copy its command and paste it straight into your terminal.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {PROCEDURAL_EXAMPLES.map((meta, idx) => {
          const reel = builtReels[idx];
          const frame = reel.frames[frameTick % reel.frames.length];
          const isCurrent = activeExampleId === meta.id;

          return (
            <article
              key={meta.id}
              className="flex flex-col rounded-xl border border-[#232832] bg-[#14171C] p-4"
            >
              <AsciiViewport
                frame={frame}
                cols={reel.cols}
                rows={reel.rows}
                colorMode={reel.colorMode}
                compareMode="ascii"
                isPlaying
                isConverting={false}
                progress={1}
                onFileDrop={() => {}}
                onUploadClick={onUploadClick}
                compact
              />

              <div className="mt-4 flex flex-col flex-1">
                <h3 className="font-display text-base font-semibold text-[#E8EAEE]">
                  {meta.title}
                </h3>
                <p className="mt-1 text-xs text-[#949EAD] leading-relaxed">
                  {meta.tagline}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums text-[#647082]">
                  <span>{meta.cols}×{meta.rows}</span>
                  <span aria-hidden="true">·</span>
                  <span>{meta.fps} fps</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDuration(meta.frameCount / meta.fps)}</span>
                </div>

                <div className="mt-4 flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectExample(meta.id)}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isCurrent
                        ? 'bg-[#22C55E] text-[#062010]'
                        : 'border border-[#232832] bg-[#1B1F27] text-[#E8EAEE] hover:bg-[#232832]'
                    }`}
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isCurrent ? 'Loaded in Studio' : 'Open in Studio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyCommand(meta.id)}
                    aria-label={`Copy terminal command for ${meta.title}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232832] bg-[#0D0F12] px-3 py-2 text-xs font-medium text-[#E8EAEE] transition-colors hover:bg-[#1B1F27] whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === meta.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Command</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
