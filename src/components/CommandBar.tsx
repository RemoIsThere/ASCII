import { useState } from 'react';
import { Check, Copy, Download, Share2 } from 'lucide-react';
import { type PlatformId } from '../utils/asciiTypes';
import {
  getUnixCommand,
  getWindowsCmdCommand,
  getWindowsPowerShellCommand,
  getWindowsPowerShellScriptOneLiner,
} from '../utils/scriptGenerators';

export interface CommandBarProps {
  baseUrl: string;
  reelId: string | null;
  isPublished: boolean;
  isPublishing: boolean;
  hasReel: boolean;
  publishError: string | null;
  loopStream: boolean;
  onLoopStreamChange: (loop: boolean) => void;
  onPublish: () => void;
  onDownload: (format: 'sh' | 'ps1' | 'py' | 'txt') => void;
}

const PLATFORMS: Array<{ id: PlatformId; label: string }> = [
  { id: 'unix', label: 'macOS / Linux' },
  { id: 'cmd', label: 'Windows CMD' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'offline', label: 'Offline Script' },
];

export function CommandBar({
  baseUrl,
  reelId,
  isPublished,
  isPublishing,
  hasReel,
  publishError,
  loopStream,
  onLoopStreamChange,
  onPublish,
  onDownload,
}: CommandBarProps) {
  const [platform, setPlatform] = useState<PlatformId>('unix');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const effectiveId = reelId || 'sample';
  const isCustomUnpublished = !isPublished && hasReel;

  const command =
    platform === 'unix'
      ? getUnixCommand({ baseUrl, reelId: effectiveId, loop: loopStream })
      : platform === 'cmd'
        ? getWindowsCmdCommand({ baseUrl, reelId: effectiveId, loop: loopStream })
        : platform === 'powershell'
          ? getWindowsPowerShellCommand({ baseUrl, reelId: effectiveId, loop: loopStream })
          : getWindowsPowerShellScriptOneLiner({ baseUrl, reelId: effectiveId });

  const helperText =
    platform === 'unix'
      ? 'Runs with built-in curl. No packages required. Press Ctrl+C to exit.'
      : platform === 'cmd'
        ? 'Runs in Windows 10/11 Command Prompt or Windows Terminal using built-in curl.exe.'
        : platform === 'powershell'
          ? 'Runs directly in PowerShell using built-in curl.exe. Zero installs needed.'
          : 'Download a standalone file that works offline forever with no server needed.';

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  return (
    <section
      aria-label="One-command terminal playback"
      className="rounded-xl border border-[#232832] bg-[#14171C] p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-base font-semibold text-[#E8EAEE]">
          Run in any terminal with one command
        </h2>

        {/* Interactive OS segmented control */}
        <div
          role="tablist"
          aria-label="Operating system"
          className="grid grid-cols-2 gap-1 rounded-lg bg-[#0D0F12] p-1 sm:inline-flex sm:items-center"
        >
          {PLATFORMS.map((p) => {
            const active = platform === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPlatform(p.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E] ${
                  active
                    ? 'bg-[#1B1F27] text-[#E8EAEE]'
                    : 'text-[#949EAD] hover:text-[#E8EAEE]'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {isCustomUnpublished ? (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-[#232832] bg-[#0D0F12] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#949EAD]">
            Publish your converted ASCII frames to generate a shareable zero-install command for Windows, macOS, and Linux.
          </p>
          <button
            type="button"
            onClick={onPublish}
            disabled={isPublishing}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2 text-sm font-semibold text-[#062010] transition-colors hover:bg-[#16A34A] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>{isPublishing ? 'Publishing...' : 'Publish Command'}</span>
          </button>
        </div>
      ) : platform === 'offline' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          {(
            [
              { fmt: 'sh', label: 'macOS / Linux (.sh)', hint: 'Run: sh clip.sh' },
              { fmt: 'ps1', label: 'Windows (.ps1)', hint: 'Run: pwsh clip.ps1' },
              { fmt: 'py', label: 'Cross-Platform (.py)', hint: 'Run: python3 clip.py' },
              { fmt: 'txt', label: 'Plain Frames (.txt)', hint: 'Raw ASCII text' },
            ] as const
          ).map((item) => (
            <button
              key={item.fmt}
              type="button"
              disabled={!hasReel}
              onClick={() => onDownload(item.fmt)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#232832] bg-[#0D0F12] px-3.5 py-2 text-xs font-medium text-[#E8EAEE] transition-colors hover:border-[#22C55E]/60 hover:bg-[#1B1F27] disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
          <div className="studio-scroll flex flex-1 items-center overflow-x-auto rounded-lg border border-[#232832] bg-[#0D0F12] px-4 py-2.5">
            <code
              data-testid="one-liner-command"
              className="font-mono text-sm text-[#E8EAEE] whitespace-nowrap select-all"
            >
              {command}
            </code>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy(command, platform)}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#232832] bg-[#1B1F27] px-4 py-2.5 text-sm font-medium text-[#E8EAEE] transition-colors hover:bg-[#232832] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
            >
              {copiedKey === platform ? (
                <>
                  <Check className="h-4 w-4 text-[#22C55E]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onPublish}
              disabled={!hasReel || isPublishing}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#062010] transition-colors hover:bg-[#16A34A] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22C55E]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>{isPublishing ? 'Publishing...' : 'Publish New'}</span>
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-col gap-2 text-xs text-[#949EAD] sm:flex-row sm:items-center sm:justify-between">
        <p>{helperText}</p>
        {platform !== 'offline' && !isCustomUnpublished && (
          <label className="inline-flex items-center gap-2 text-xs text-[#949EAD] cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={loopStream}
              onChange={(e) => onLoopStreamChange(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#22C55E] rounded"
            />
            <span>Loop stream continuously</span>
          </label>
        )}
      </div>

      {publishError && (
        <p role="alert" className="mt-2.5 text-xs font-medium text-red-400">
          {publishError}
        </p>
      )}
    </section>
  );
}
