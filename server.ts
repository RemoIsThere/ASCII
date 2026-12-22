import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response } from 'express';
import {
  estimateReelBytes,
  isValidReelId,
  renderFrameForMode,
  validateReelPayload,
} from './src/utils/asciiEngine.ts';
import {
  type AsciiReel,
  type ColorMode,
  LIMITS,
  type ReelSummary,
} from './src/utils/asciiTypes.ts';
import {
  buildProceduralReel,
  PROCEDURAL_EXAMPLES,
} from './src/utils/proceduralExamples.ts';
import {
  generatePlainTextFrames,
  generatePowerShellScript,
  generatePythonScript,
  generateShellScript,
  getUnixCommand,
  getWindowsCmdCommand,
  getWindowsPowerShellCommand,
  getWindowsPowerShellScriptOneLiner,
  slugifyFilename,
} from './src/utils/scriptGenerators.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const DATA_DIR = path.resolve(process.cwd(), 'data', 'reels');
const MAX_STORED_USER_REELS = 40;

const reelStore = new Map<string, AsciiReel>();

function ensureDataDir(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function summarizeReel(reel: AsciiReel): ReelSummary {
  return {
    id: reel.id,
    title: reel.title,
    cols: reel.cols,
    rows: reel.rows,
    fps: reel.fps,
    frameCount: reel.frames.length,
    durationSec: Number((reel.frames.length / Math.max(1, reel.fps)).toFixed(2)),
    colorMode: reel.colorMode,
    charset: reel.charset,
    byteSize: estimateReelBytes(reel.frames),
    createdAt: reel.createdAt,
    isExample: reel.isExample,
  };
}

function resolveSafeReelPath(id: string): string | null {
  if (!isValidReelId(id)) return null;
  const resolved = path.resolve(DATA_DIR, `${id}.json`);
  if (!resolved.startsWith(DATA_DIR + path.sep)) return null;
  return resolved;
}

function seedAndLoadReels(): void {
  const samplePath = path.resolve(process.cwd(), 'public', 'assets', 'sample-reel.json');
  if (fs.existsSync(samplePath)) {
    try {
      const raw = fs.readFileSync(samplePath, 'utf8');
      const parsed = JSON.parse(raw) as AsciiReel;
      if (parsed && isValidReelId(parsed.id) && Array.isArray(parsed.frames)) {
        reelStore.set(parsed.id, { ...parsed, isExample: true });
      }
    } catch {
      // Ignore unreadable sample file
    }
  }

  for (const example of PROCEDURAL_EXAMPLES) {
    const reel = buildProceduralReel(example.id);
    reelStore.set(reel.id, reel);
  }

  try {
    ensureDataDir();
    const files = fs.readdirSync(DATA_DIR).filter((f) => f.endsWith('.json'));
    for (const file of files) {
      const id = file.slice(0, -5);
      const fullPath = resolveSafeReelPath(id);
      if (!fullPath) continue;
      try {
        const raw = fs.readFileSync(fullPath, 'utf8');
        const parsed = JSON.parse(raw) as AsciiReel;
        if (parsed && isValidReelId(parsed.id) && Array.isArray(parsed.frames)) {
          reelStore.set(parsed.id, parsed);
        }
      } catch {
        // Ignore corrupted reel file
      }
    }
  } catch {
    // Continue cleanly with in-memory seeded examples
  }
}

function pruneOldDiskReels(): void {
  const userReels = Array.from(reelStore.values())
    .filter((r) => !r.isExample)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  while (userReels.length > MAX_STORED_USER_REELS) {
    const oldest = userReels.shift();
    if (!oldest) break;
    reelStore.delete(oldest.id);
    const filePath = resolveSafeReelPath(oldest.id);
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore unlink errors
      }
    }
  }
}

function getSafePublicBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && /^https?:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?/.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim();
  const hostHeader = forwardedHost || String(req.headers.host || `localhost:${PORT}`).trim();
  const validHost = /^[a-zA-Z0-9.-]+(:[0-9]{1,5})?$/.test(hostHeader)
    ? hostHeader
    : `localhost:${PORT}`;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const proto = forwardedProto === 'https' || req.secure ? 'https' : 'http';
  return `${proto}://${validHost}`;
}

function generateUniqueId(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  for (let attempt = 0; attempt < 16; attempt++) {
    const bytes = crypto.randomBytes(7);
    let id = '';
    for (let i = 0; i < 7; i++) {
      id += alphabet[bytes[i] % alphabet.length];
    }
    if (!reelStore.has(id)) return id;
  }
  return `r${Date.now().toString(36).slice(-6)}`;
}

function isTerminalUserAgent(req: Request): boolean {
  if (req.query.raw === '1' || req.query.stream === '1') return true;
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (
    ua.includes('curl') ||
    ua.includes('wget') ||
    ua.includes('httpie') ||
    ua.includes('powershell') ||
    ua.includes('python') ||
    ua.includes('libfetch') ||
    ua.includes('go-http-client')
  ) {
    return true;
  }
  const accept = String(req.headers.accept || '').toLowerCase();
  return !accept.includes('text/html');
}

function parseColorOverride(raw: unknown): ColorMode | 'auto' {
  const val = String(raw || '').toLowerCase();
  if (
    val === 'mono' ||
    val === 'phosphor' ||
    val === 'amber' ||
    val === 'ansi256' ||
    val === 'truecolor'
  ) {
    return val;
  }
  return 'auto';
}

async function startServer(): Promise<void> {
  seedAndLoadReels();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, count: reelStore.size });
  });

  app.get('/api/reels', (_req: Request, res: Response) => {
    const list = Array.from(reelStore.values())
      .map(summarizeReel)
      .sort((a, b) => {
        if (a.isExample && !b.isExample) return -1;
        if (!a.isExample && b.isExample) return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
    res.json({ reels: list });
  });

  app.get('/api/reels/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').toLowerCase();
    if (!isValidReelId(id)) {
      res.status(400).json({ error: 'Invalid reel identifier.' });
      return;
    }
    const reel = reelStore.get(id);
    if (!reel) {
      res.status(404).json({ error: 'Reel not found.' });
      return;
    }
    const baseUrl = getSafePublicBaseUrl(req);
    res.json({
      reel,
      summary: summarizeReel(reel),
      commands: {
        unix: getUnixCommand({ baseUrl, reelId: id }),
        cmd: getWindowsCmdCommand({ baseUrl, reelId: id }),
        powershell: getWindowsPowerShellCommand({ baseUrl, reelId: id }),
        powershellScript: getWindowsPowerShellScriptOneLiner({ baseUrl, reelId: id }),
      },
    });
  });

  app.post('/api/reels', (req: Request, res: Response) => {
    const validation = validateReelPayload(req.body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const byteSize = estimateReelBytes(validation.data.frames);
    if (byteSize > LIMITS.maxPayloadBytes) {
      res.status(413).json({
        error: 'ASCII animation exceeds the 14 MB limit. Try fewer columns, shorter trim, or lower FPS.',
      });
      return;
    }

    const id = generateUniqueId();
    const reel: AsciiReel = {
      ...validation.data,
      id,
      createdAt: new Date().toISOString(),
      isExample: false,
    };

    reelStore.set(id, reel);
    const filePath = resolveSafeReelPath(id);
    if (filePath) {
      try {
        ensureDataDir();
        fs.writeFileSync(filePath, JSON.stringify(reel), 'utf8');
      } catch {
        // Keep available in memory even if disk write fails
      }
    }
    pruneOldDiskReels();

    const baseUrl = getSafePublicBaseUrl(req);
    res.status(201).json({
      id,
      summary: summarizeReel(reel),
      shareUrl: `${baseUrl}/r/${id}`,
      commands: {
        unix: getUnixCommand({ baseUrl, reelId: id }),
        cmd: getWindowsCmdCommand({ baseUrl, reelId: id }),
        powershell: getWindowsPowerShellCommand({ baseUrl, reelId: id }),
        powershellScript: getWindowsPowerShellScriptOneLiner({ baseUrl, reelId: id }),
      },
    });
  });

  // Zero-install ANSI HTTP stream endpoint (works with curl / curl.exe / wget directly)
  app.get('/play/:id', (req: Request, res: Response) => {
    const id = String(req.params.id || '').toLowerCase();
    if (!isValidReelId(id)) {
      res.status(400).type('text/plain').send('Invalid reel ID.\n');
      return;
    }

    const reel = reelStore.get(id);
    if (!reel) {
      res.status(404).type('text/plain').send('ASCII reel not found or expired.\n');
      return;
    }

    if (!isTerminalUserAgent(req)) {
      res.redirect(302, `/r/${id}`);
      return;
    }

    const shouldLoop = req.query.loop !== '0';
    const rawFps = Number(req.query.fps);
    const fps = Number.isFinite(rawFps)
      ? Math.max(LIMITS.minFps, Math.min(LIMITS.maxFps, Math.round(rawFps)))
      : reel.fps;
    const colorOverride = parseColorOverride(req.query.color);
    const intervalMs = Math.max(40, Math.round(1000 / fps));

    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const ESC = '\x1b';
    // Hide cursor & clear viewport once
    res.write(`${ESC}[?25l${ESC}[2J`);

    let frameIdx = 0;
    let closed = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const finish = () => {
      if (closed) return;
      closed = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (!res.writableEnded) {
        try {
          res.write(`${ESC}[?25h${ESC}[0m\n`);
          res.end();
        } catch {
          // Socket already closed by client
        }
      }
    };

    const writeCurrentFrame = () => {
      if (closed || res.writableEnded) {
        finish();
        return;
      }
      const frame = reel.frames[frameIdx];
      const payload = renderFrameForMode(frame, colorOverride);
      try {
        res.write(`${ESC}[H${payload}\n`);
      } catch {
        finish();
        return;
      }
      frameIdx += 1;
      if (frameIdx >= reel.frames.length) {
        if (shouldLoop) {
          frameIdx = 0;
        } else {
          finish();
        }
      }
    };

    req.on('close', finish);
    res.on('close', finish);

    writeCurrentFrame();
    if (!closed) {
      timer = setInterval(writeCurrentFrame, intervalMs);
    }
  });

  // Self-contained zero-dependency downloadable players (.sh, .ps1, .py, .txt)
  app.get('/script/:id/:format', (req: Request, res: Response) => {
    const id = String(req.params.id || '').toLowerCase();
    const format = String(req.params.format || '').toLowerCase();
    if (!isValidReelId(id)) {
      res.status(400).type('text/plain').send('Invalid reel ID.\n');
      return;
    }

    const reel = reelStore.get(id);
    if (!reel) {
      res.status(404).type('text/plain').send('ASCII reel not found or expired.\n');
      return;
    }

    const colorOverride = parseColorOverride(req.query.color);
    const baseName = slugifyFilename(reel.title);
    const download = req.query.dl === '1';

    let content = '';
    let contentType = 'text/plain; charset=utf-8';
    let ext = 'txt';

    if (format === 'sh') {
      content = generateShellScript(reel, colorOverride);
      ext = 'sh';
    } else if (format === 'ps1') {
      content = generatePowerShellScript(reel, colorOverride);
      ext = 'ps1';
    } else if (format === 'py') {
      content = generatePythonScript(reel, colorOverride);
      ext = 'py';
    } else if (format === 'txt') {
      content = generatePlainTextFrames(reel);
      ext = 'txt';
    } else {
      res.status(400).type('text/plain').send('Supported formats: sh, ps1, py, txt.\n');
      return;
    }

    res.setHeader('Content-Type', contentType);
    if (download) {
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.${ext}"`);
    }
    res.setHeader('Cache-Control', 'no-store');
    res.send(content);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/play/') || req.path.startsWith('/script/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GlyphCast server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start GlyphCast server:', err);
  process.exit(1);
});
