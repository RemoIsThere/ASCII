import { type AsciiReel, type ConversionSettings } from './asciiTypes';
import { rgbaToAsciiFrame } from './asciiEngine';

export interface ProceduralExampleMeta {
  id: 'torus' | 'tunnel' | 'orbit';
  title: string;
  tagline: string;
  cols: number;
  rows: number;
  fps: number;
  frameCount: number;
  defaultSettings: ConversionSettings;
}

export const PROCEDURAL_EXAMPLES: ProceduralExampleMeta[] = [
  {
    id: 'torus',
    title: 'Torus Knot',
    tagline: 'Shaded 3D spinning torus with specular rim lighting',
    cols: 84,
    rows: 26,
    fps: 12,
    frameCount: 48,
    defaultSettings: {
      cols: 84,
      fps: 12,
      charset: 'classic',
      colorMode: 'truecolor',
      brightness: 0,
      contrast: 18,
      invert: false,
      dither: false,
    },
  },
  {
    id: 'tunnel',
    title: 'Warp Tunnel',
    tagline: 'Infinite geometric ring tunnel sweeping toward the viewer',
    cols: 84,
    rows: 26,
    fps: 12,
    frameCount: 36,
    defaultSettings: {
      cols: 84,
      fps: 12,
      charset: 'blocks',
      colorMode: 'phosphor',
      brightness: 0,
      contrast: 14,
      invert: false,
      dither: false,
    },
  },
  {
    id: 'orbit',
    title: 'Solar Orbit',
    tagline: 'Tilted ringed planet with orbiting moons in deep space',
    cols: 84,
    rows: 26,
    fps: 12,
    frameCount: 48,
    defaultSettings: {
      cols: 84,
      fps: 12,
      charset: 'classic',
      colorMode: 'amber',
      brightness: 2,
      contrast: 20,
      invert: false,
      dither: false,
    },
  },
];

/**
 * Generates an RGBA pixel buffer for a single frame of a procedural example.
 * Shared between browser preview (for live re-styling sliders & split compare)
 * and server startup seeding (for instant curl streaming).
 */
export function renderProceduralRgba(
  exampleId: ProceduralExampleMeta['id'],
  frameIndex: number,
  frameCount: number,
  cols: number,
  rows: number,
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(cols * rows * 4);
  const t = (frameIndex % frameCount) / frameCount;
  const tau = Math.PI * 2;
  const angle = t * tau;

  // Fill dark alpha-opaque background
  for (let i = 0; i < cols * rows; i++) {
    rgba[i * 4 + 3] = 255;
  }

  if (exampleId === 'torus') {
    const zBuffer = new Float32Array(cols * rows);
    const A = angle;
    const B = angle * 0.5 + 0.6;
    const cosA = Math.cos(A);
    const sinA = Math.sin(A);
    const cosB = Math.cos(B);
    const sinB = Math.sin(B);

    const R1 = 1.0;
    const R2 = 2.05;
    const K2 = 5.4;
    const K1 = cols * K2 * 3 / (8 * (R1 + R2));

    for (let theta = 0; theta < tau; theta += 0.042) {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      for (let phi = 0; phi < tau; phi += 0.016) {
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        const circleX = R2 + R1 * cosT;
        const circleY = R1 * sinT;

        const x = circleX * (cosB * cosP + sinA * sinB * sinP) - circleY * cosA * sinB;
        const y = circleX * (sinB * cosP - sinA * cosB * sinP) + circleY * cosA * cosB;
        const z = K2 + cosA * circleX * sinP + circleY * sinA;
        const ooz = 1 / z;

        const xp = Math.floor(cols / 2 + K1 * ooz * x);
        const yp = Math.floor(rows / 2 - K1 * ooz * y * 0.48);
        if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;

        const L =
          cosP * cosT * sinB -
          cosA * cosT * sinP -
          sinA * sinT +
          cosB * (cosA * sinT - cosT * sinA * sinP);

        const idx = yp * cols + xp;
        if (ooz > zBuffer[idx]) {
          zBuffer[idx] = ooz;
          const lum = Math.max(0.14, Math.min(1, (L + 0.38) / 1.6));
          // Cool cyan-emerald-white studio rim palette
          const phase = (phi / tau + t) % 1;
          const r = Math.round(lum * (70 + 165 * Math.pow(lum, 2) + 35 * Math.sin(phase * tau)));
          const g = Math.round(lum * (195 + 60 * lum));
          const b = Math.round(lum * (145 + 100 * (0.5 + 0.5 * Math.cos(phase * tau))));
          const p = idx * 4;
          rgba[p] = Math.min(255, Math.max(0, r));
          rgba[p + 1] = Math.min(255, Math.max(0, g));
          rgba[p + 2] = Math.min(255, Math.max(0, b));
        }
      }
    }
    return rgba;
  }

  if (exampleId === 'tunnel') {
    const cx = cols / 2;
    const cy = rows / 2;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const dx = (x - cx) / (cols * 0.5);
        const dy = ((y - cy) / (rows * 0.5)) * 1.05;
        const dist = Math.sqrt(dx * dx + dy * dy) + 0.0001;
        const theta = Math.atan2(dy, dx);

        const z = 1.6 / dist;
        const rings = 0.5 + 0.5 * Math.cos(z * 5.2 - angle * 3.0);
        const spokes = 0.5 + 0.5 * Math.cos(theta * 8.0 + z * 0.9 + Math.sin(angle) * 0.5);
        const depthFade = Math.min(1, dist * 1.45);
        const intensity = Math.max(
          0,
          Math.min(1, (rings * 0.72 + spokes * 0.38) * depthFade - 0.14),
        );

        const p = (y * cols + x) * 4;
        rgba[p] = Math.round(intensity * 90);
        rgba[p + 1] = Math.round(intensity * 255);
        rgba[p + 2] = Math.round(intensity * 155);
      }
    }
    return rgba;
  }

  // 'orbit' — Tilted ringed planet with crisp Saturn silhouette, orbiting moon & starfield
  const cx = cols * 0.5;
  const cy = rows * 0.5;
  const radius = Math.min(cols * 0.17, rows * 0.36);

  // Subtle deterministic starfield
  for (let s = 0; s < 28; s++) {
    const sx = Math.floor((s * 73 + 17) % cols);
    const sy = Math.floor((s * 31 + 11) % rows);
    const twinkle = 0.35 + 0.25 * Math.sin(angle * 2 + s * 1.7);
    const p = (sy * cols + sx) * 4;
    rgba[p] = Math.round(220 * twinkle);
    rgba[p + 1] = Math.round(210 * twinkle);
    rgba[p + 2] = Math.round(185 * twinkle);
  }

  const lightX = Math.cos(angle * 0.5 - 0.75);
  const lightY = -0.35;
  const lightZ = 0.78;
  const lightLen = Math.hypot(lightX, lightY, lightZ);

  const moon1X = cx + Math.cos(angle) * radius * 3.1;
  const moon1Y = cy + Math.sin(angle) * radius * 0.34;
  const moon1Z = Math.sin(angle);
  const moon1R = Math.max(1.8, radius * 0.26);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const dx = (x - cx) * 0.5; // compensate char aspect
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);

      // Tilted ring plane equation (classic Saturn tilt)
      const tilt = -0.26;
      const rx = dx * Math.cos(tilt) - dy * Math.sin(tilt);
      const ry = (dx * Math.sin(tilt) + dy * Math.cos(tilt)) * 3.1;
      const ringDist = Math.hypot(rx, ry);
      const onRing = ringDist > radius * 1.24 && ringDist < radius * 2.28;
      const ringFront = ry >= 0;

      const drawPlanet = dist <= radius;
      const drawRing = onRing && (!drawPlanet || ringFront);

      const p = (y * cols + x) * 4;
      if (drawPlanet && !drawRing) {
        const nz = Math.sqrt(Math.max(0, radius * radius - dist * dist)) / radius;
        const nx = dx / radius;
        const ny = dy / radius;
        const band = 0.84 + 0.16 * Math.sin(ny * 8.5 + Math.sin(angle) * 0.25);
        const dot = Math.max(
          0.16,
          (nx * lightX + ny * lightY + nz * lightZ) / lightLen,
        );
        const lum = Math.min(1, dot * band * 1.18);
        rgba[p] = Math.round(lum * 255);
        rgba[p + 1] = Math.round(lum * 200);
        rgba[p + 2] = Math.round(lum * 105);
      } else if (drawRing) {
        const gap = ringDist > radius * 1.72 && ringDist < radius * 1.84;
        const stripe = gap ? 0.18 : 0.72 + 0.28 * Math.cos((ringDist / radius) * 20);
        const lum = Math.min(1, stripe);
        rgba[p] = Math.round(lum * 245);
        rgba[p + 1] = Math.round(lum * 190);
        rgba[p + 2] = Math.round(lum * 115);
      }

      // Orbiting moon
      const d1 = Math.hypot((x - moon1X) * 0.5, y - moon1Y);
      if (d1 <= moon1R && (moon1Z > 0 || !drawPlanet)) {
        const mz = Math.sqrt(Math.max(0, moon1R * moon1R - d1 * d1)) / moon1R;
        const lum = Math.max(0.32, mz);
        rgba[p] = Math.round(lum * 255);
        rgba[p + 1] = Math.round(lum * 228);
        rgba[p + 2] = Math.round(lum * 175);
      }
    }
  }
  return rgba;
}

export function buildProceduralReel(
  exampleId: ProceduralExampleMeta['id'],
  settingsOverride?: Partial<ConversionSettings>,
): AsciiReel {
  const meta = PROCEDURAL_EXAMPLES.find((e) => e.id === exampleId) || PROCEDURAL_EXAMPLES[0];
  const settings: ConversionSettings = {
    ...meta.defaultSettings,
    ...settingsOverride,
  };
  const cols = settings.cols;
  const rows = Math.max(12, Math.min(48, Math.round((meta.rows / meta.cols) * cols)));
  const frames = [];

  for (let i = 0; i < meta.frameCount; i++) {
    const rgba = renderProceduralRgba(meta.id, i, meta.frameCount, cols, rows);
    frames.push(rgbaToAsciiFrame(rgba, cols, rows, settings));
  }

  return {
    id: meta.id,
    title: meta.title,
    cols,
    rows,
    fps: settings.fps,
    colorMode: settings.colorMode,
    charset: settings.charset,
    frames,
    createdAt: '2026-12-22T00:00:00.000Z',
    isExample: true,
    sourceLabel: 'Built-in example',
  };
}
