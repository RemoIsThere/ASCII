import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileText, Monitor, Terminal } from 'lucide-react';
import { type AsciiReel, type ReelSummary } from '../utils/asciiTypes';
import { formatBytes, formatDuration } from '../utils/asciiEngine';
import {
  buildStreamUrl,
  getUnixCommand,
  getWindowsCmdCommand,
  getWindowsPowerShellScriptOneLiner,
} from '../utils/scriptGenerators';

export interface CommandsAndExportProps {
  baseUrl: string;
  activeReel: AsciiReel | null;
  activeReelId: string;
  isPublished: boolean;
  recentReels: ReelSummary[];
  onLoadReelById: (id: string) => void;
  onDownload: (format: 'sh' | 'ps1' | 'py' | 'txt') => void;
}

export function CommandsAndExport({
  baseUrl,
  activeReel,
  activeReelId,
  isPublished,
  recentReels,
  onLoadReelById,
  onDownload,
}: CommandsAndExportProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const safeId = isPublished ? activeReelId : 'torus';

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(key);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const rows = [
    {
      key: 'mac-linux',
      os: 'macOS & Linux',
      detail: 'Terminal, iTerm2, GNOME, Kitty, Alacritty — uses built-in curl',
      cmd: getUnixCommand({ baseUrl, reelId: safeId }),
    },
    {
      key: 'win-cmd',
      os: 'Windows 10 / 11 (CMD & Terminal)',
      detail: 'Built-in curl.exe ships with Windows 10 1803+ and Windows 11',
      cmd: getWindowsCmdCommand({ baseUrl, reelId: safeId }),
    },
    {
      key: 'win-ps-mono',
      os: 'Single Play (No Loop)',
      detail: 'Plays the reel once from start to finish and exits cleanly',
      cmd: `curl -sN "${buildStreamUrl({ baseUrl, reelId: safeId, loop: false })}"`,
    },
    {
      key: 'color-override',
      os: 'Force Phosphor Green',
      detail: 'Override any published reel color mode on the fly via query string',
      cmd: `curl -sN "${buildStreamUrl({ baseUrl, reelId: safeId, colorOverride: 'phosphor' })}"`,
    },
    {
      key: 'ps-offline',
      os: 'PowerShell Script One-Liner',
      detail: 'Downloads & runs the self-contained base64 PowerShell player in memory',
      cmd: getWindowsPowerShellScriptOneLiner({ baseUrl, reelId: safeId }),
    },
  ];

  return (
    <>
      <section id="commands" className="scroll-mt-20 border-t border-[#232832] py-14">
        <div className="mb-8 max-w-2xl">
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#E8EAEE] [text-wrap:balance]">
            Zero-install commands for every platform
          </h2>
          <p className="mt-1.5 text-sm text-[#949EAD]">
            GlyphCast streams plain ANSI escape frames directly over HTTP. No npm, no Python packages, no ffmpeg, and no piping untrusted shell scripts.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-[#232832] bg-[#14171C]">
          <div className="divide-y divide-[#232832]">
            {rows.map((row) => (
              <div
                key={row.key}
                className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6"
              >
                <div className="min-w-0 lg:w-72 shrink-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#E8EAEE]">
                    {row.key.startsWith('win') ? (
                      <Monitor className="h-4 w-4 text-[#949EAD] shrink-0" aria-hidden="true" />
                    ) : (
                      <Terminal className="h-4 w-4 text-[#949EAD] shrink-0" aria-hidden="true" />
                    )}
                    <span>{row.os}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#949EAD]">{row.detail}</p>
                </div>

                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <div className="studio-scroll flex-1 overflow-x-auto rounded-lg border border-[#232832] bg-[#0D0F12] px-3.5 py-2">
                    <code className="font-mono text-xs text-[#E8EAEE] whitespace-nowrap">
                      {row.cmd}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(row.cmd, row.key)}
                    aria-label={`Copy ${row.os} command`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#232832] bg-[#1B1F27] px-3 py-2 text-xs font-medium text-[#E8EAEE] transition-colors hover:bg-[#232832] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === row.key ? (
                      <Check className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedId === row.key ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="export" className="scroll-mt-20 border-t border-[#232832] py-14">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#E8EAEE] [text-wrap:balance]">
              Download self-contained players
            </h2>
            <p className="mt-1.5 text-sm text-[#949EAD] max-w-lg">
              Need an offline copy that works forever without an internet connection? Export a standalone script with your frames safely encoded inside.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    fmt: 'sh',
                    title: 'Shell Script (.sh)',
                    desc: 'macOS & Linux · Run with sh file.sh',
                    icon: Terminal,
                  },
                  {
                    fmt: 'ps1',
                    title: 'PowerShell (.ps1)',
                    desc: 'Windows 10/11 · Zero dependencies',
                    icon: Monitor,
                  },
                  {
                    fmt: 'py',
                    title: 'Python 3 (.py)',
                    desc: 'All OS · Stdlib only, no pip install',
                    icon: FileCode2,
                  },
                  {
                    fmt: 'txt',
                    title: 'Plain Text (.txt)',
                    desc: 'Raw frame dump for archiving or docs',
                    icon: FileText,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.fmt}
                    type="button"
                    disabled={!activeReel}
                    onClick={() => onDownload(item.fmt)}
                    className="group flex items-start justify-between gap-3 rounded-xl border border-[#232832] bg-[#14171C] p-4 text-left transition-colors hover:border-[#22C55E]/60 hover:bg-[#1B1F27] disabled:opacity-40 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#E8EAEE]">
                        <Icon className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
                        <span>{item.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#949EAD]">{item.desc}</p>
                    </div>
                    <Download
                      className="h-4 w-4 text-[#647082] transition-colors group-hover:text-[#E8EAEE] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#E8EAEE]">
              Published reels
            </h2>
            <p className="mt-1.5 text-sm text-[#949EAD]">
              Reels hosted on this server that are ready to stream with curl immediately.
            </p>

            <div className="mt-6 overflow-hidden rounded-xl border border-[#232832] bg-[#14171C]">
              {recentReels.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-[#949EAD]">
                  No published reels yet. Convert a video and click Publish to save one here.
                </p>
              ) : (
                <div className="divide-y divide-[#232832] max-h-[296px] overflow-y-auto studio-scroll">
                  {recentReels.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#1B1F27]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#E8EAEE]">{r.title}</p>
                        <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#647082]">
                          {r.id} · {r.cols}×{r.rows} · {r.fps} fps · {formatDuration(r.durationSec)} · {formatBytes(r.byteSize)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyText(getUnixCommand({ baseUrl, reelId: r.id }), `reel-${r.id}`)}
                          aria-label={`Copy command for ${r.title}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#232832] bg-[#0D0F12] px-2.5 py-1.5 text-xs font-medium text-[#E8EAEE] transition-colors hover:bg-[#1B1F27] whitespace-nowrap cursor-pointer"
                        >
                          {copiedId === `reel-${r.id}` ? (
                            <Check className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedId === `reel-${r.id}` ? 'Copied' : 'Copy'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadReelById(r.id)}
                          aria-label={`Load ${r.title}`}
                          className="rounded-lg border border-[#232832] bg-[#0D0F12] px-3 py-1.5 text-xs font-medium text-[#E8EAEE] transition-colors hover:border-[#22C55E]/60 hover:bg-[#1B1F27] whitespace-nowrap cursor-pointer"
                        >
                          Load
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
