import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStreamUrl,
  generatePlainTextFrames,
  generatePowerShellScript,
  generatePythonScript,
  generateShellScript,
  getUnixCommand,
  getWindowsCmdCommand,
  sanitizeBaseUrl,
  slugifyFilename,
} from './scriptGenerators';
import { type AsciiReel } from './asciiTypes';

const SAMPLE_REEL: AsciiReel = {
  id: 'torus',
  title: 'Test "Quote" $(whoami)',
  cols: 4,
  rows: 2,
  fps: 10,
  colorMode: 'mono',
  charset: 'classic',
  createdAt: '2026-12-22T00:00:00.000Z',
  frames: [
    { plain: '####\n....', ansi: '####\n....' },
    { plain: '....\n@@@@', ansi: '....\n@@@@' },
  ],
};

test('sanitizeBaseUrl restricts to http/https origins', () => {
  assert.equal(sanitizeBaseUrl('https://glyph.example.com/foo/bar'), 'https://glyph.example.com');
  assert.equal(sanitizeBaseUrl('javascript:alert(1)'), 'http://localhost:3000');
});

test('command builders produce clean zero-install curl commands with query options', () => {
  const url = buildStreamUrl({
    baseUrl: 'https://glyph.example.com',
    reelId: 'abc123',
    loop: false,
    fps: 16,
    colorOverride: 'phosphor',
  });
  assert.equal(url, 'https://glyph.example.com/play/abc123?loop=0&fps=16&color=phosphor');
  assert.equal(
    getUnixCommand({ baseUrl: 'https://glyph.example.com', reelId: 'abc123' }),
    'curl -sN "https://glyph.example.com/play/abc123"',
  );
  assert.equal(
    getWindowsCmdCommand({ baseUrl: 'https://glyph.example.com', reelId: 'abc123' }),
    'curl.exe -sN "https://glyph.example.com/play/abc123"',
  );
});

test('generated .sh script safely base64-encodes frames and restores terminal cursor', () => {
  const script = generateShellScript(SAMPLE_REEL);
  assert.ok(script.startsWith('#!/usr/bin/env sh'));
  assert.ok(script.includes('base64 -d'));
  assert.ok(script.includes('trap cleanup EXIT INT TERM'));
  // Raw frame text must not appear unencoded in the shell command body
  assert.ok(!script.includes('@@@@'));
});

test('generated .ps1 script safely base64-encodes frames for Windows PowerShell', () => {
  const script = generatePowerShellScript(SAMPLE_REEL);
  assert.ok(script.includes('FromBase64String'));
  assert.ok(script.includes('Start-Sleep -Milliseconds 100'));
  assert.ok(!script.includes('@@@@'));
});

test('generated .py script safely JSON-encodes frames and enables Windows ANSI', () => {
  const script = generatePythonScript(SAMPLE_REEL);
  assert.ok(script.startsWith('#!/usr/bin/env python3'));
  assert.ok(script.includes('if os.name == "nt":'));
  assert.ok(script.includes('json.loads('));
});

test('generatePlainTextFrames and slugifyFilename format cleanly', () => {
  const txt = generatePlainTextFrames(SAMPLE_REEL);
  assert.ok(txt.includes('4x2 @ 10 fps'));
  assert.ok(txt.includes('@@@@'));
  assert.equal(slugifyFilename('My Cool Video! 2026'), 'my-cool-video-2026');
});
