import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustLuminance,
  computeRows,
  isValidReelId,
  parseAnsiLine,
  rgbaToAsciiFrame,
  rgbToAnsi256,
  rgbToLuminance,
  sanitizeAnsiFrame,
  sanitizeTitle,
  validateReelPayload,
} from './asciiEngine';
import { DEFAULT_SETTINGS } from './asciiTypes';

test('computeRows preserves terminal character aspect ratio and clamps bounds', () => {
  assert.equal(computeRows(1920, 1080, 80, 0.48), 22);
  assert.equal(computeRows(1080, 1920, 60, 0.48), 51);
  assert.equal(computeRows(1000, 10, 40, 0.48), 8); // min clamp
});

test('rgbToLuminance maps black, white, and perceptual green properly', () => {
  assert.equal(rgbToLuminance(0, 0, 0), 0);
  assert.equal(Math.round(rgbToLuminance(255, 255, 255) * 1000) / 1000, 1);
  assert.ok(rgbToLuminance(0, 255, 0) > rgbToLuminance(0, 0, 255));
});

test('adjustLuminance clamps safely into [0, 1]', () => {
  assert.equal(adjustLuminance(0.9, 80, 60), 1);
  assert.equal(adjustLuminance(0.1, -80, 60), 0);
  assert.equal(adjustLuminance(0.5, 0, 0), 0.5);
});

test('rgbToAnsi256 encodes black, white, and saturated colors', () => {
  assert.equal(rgbToAnsi256(0, 0, 0), 16);
  assert.equal(rgbToAnsi256(255, 255, 255), 231);
  const red = rgbToAnsi256(255, 0, 0);
  assert.ok(red >= 16 && red <= 231);
});

test('rgbaToAsciiFrame outputs matching plain and ANSI lines for all color modes', () => {
  const rgba = new Uint8ClampedArray([
    0, 0, 0, 255, 255, 255, 255, 255,
    255, 0, 0, 255, 0, 255, 0, 255,
  ]);
  const mono = rgbaToAsciiFrame(rgba, 2, 2, {
    ...DEFAULT_SETTINGS,
    colorMode: 'mono',
    charset: 'classic',
    brightness: 0,
    contrast: 0,
  });
  assert.equal(mono.plain, ' @\n:*');
  assert.equal(mono.ansi, mono.plain);

  const highContrast = rgbaToAsciiFrame(rgba, 2, 2, {
    ...DEFAULT_SETTINGS,
    colorMode: 'mono',
    charset: 'classic',
    brightness: 0,
    contrast: 16,
  });
  assert.equal(highContrast.plain, ' @\n.#');

  const truecolor = rgbaToAsciiFrame(rgba, 2, 2, { ...DEFAULT_SETTINGS, colorMode: 'truecolor', charset: 'blocks' });
  assert.ok(truecolor.ansi.includes('\x1b[38;2;'));
  assert.ok(truecolor.ansi.includes('\x1b[0m'));
});

test('sanitizeAnsiFrame preserves SGR colors but strips dangerous OSC/control codes', () => {
  const malicious = '\x1b]0;pwned\x07\x1b[38;2;10;20;30mHi\x1b[0m\r\x07';
  const clean = sanitizeAnsiFrame(malicious);
  assert.equal(clean, ']0;pwned\x1b[38;2;10;20;30mHi\x1b[0m');
  assert.ok(!clean.includes('\x07'));
  assert.ok(!clean.includes('\x1b]'));
});

test('parseAnsiLine converts truecolor and 256-color sequences to spans', () => {
  const spans = parseAnsiLine('\x1b[38;2;10;200;100mAB\x1b[0mC');
  assert.equal(spans.length, 2);
  assert.equal(spans[0].text, 'AB');
  assert.equal(spans[0].color, 'rgb(10, 200, 100)');
  assert.equal(spans[1].text, 'C');
  assert.equal(spans[1].color, undefined);
});

test('sanitizeTitle and isValidReelId enforce clean boundaries', () => {
  assert.equal(sanitizeTitle('  Hello\x1b[31m\nWorld  '), 'Hello[31m World');
  assert.equal(sanitizeTitle('   '), 'Untitled ASCII Reel');
  assert.equal(isValidReelId('torus'), true);
  assert.equal(isValidReelId('a7x9k2p'), true);
  assert.equal(isValidReelId('../etc'), false);
  assert.equal(isValidReelId('BAD!'), false);
});

test('validateReelPayload accepts valid payloads and rejects invalid bounds', () => {
  const valid = validateReelPayload({
    title: 'My Clip',
    cols: 60,
    rows: 20,
    fps: 12,
    colorMode: 'phosphor',
    charset: 'classic',
    frames: [{ plain: 'abc', ansi: '\x1b[38;2;74;222;128mabc\x1b[0m' }],
  });
  assert.equal(valid.ok, true);

  const badCols = validateReelPayload({
    cols: 999,
    rows: 20,
    fps: 12,
    colorMode: 'mono',
    charset: 'classic',
    frames: [{ plain: 'a', ansi: 'a' }],
  });
  assert.equal(badCols.ok, false);
});
