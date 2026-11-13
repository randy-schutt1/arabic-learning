import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkPairs, PAIRS, parseTokens, ratio, TEXT, UI } from '../../scripts/design/contrast.mjs';

// DS1 (docs/design-system.md § 1.1): every colour pairing the components use meets WCAG 2.2 AA
// in light and dark. These tests prove the check itself can fail, then that the real tokens pass.

const css = readFileSync('src/app/globals.css', 'utf8');
const tokens = parseTokens(css);

describe('contrast check', () => {
  it('computes WCAG ratios', () => {
    expect(ratio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(ratio('#ffffff', '#ffffff')).toBe(1);
    expect(ratio('#777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  it('reads the light and dark token blocks separately', () => {
    expect(tokens.light.paper).toBe('#f7f3ea');
    expect(tokens.dark.paper).toBe('#15130f');
    expect(Object.keys(tokens.light).sort()).toEqual(Object.keys(tokens.dark).sort());
  });

  it('every pairing names tokens that exist in both themes', () => {
    for (const p of PAIRS) {
      for (const theme of ['light', 'dark'] as const) {
        expect(tokens[theme][p.fg], `${theme} --${p.fg}`).toBeDefined();
        expect(tokens[theme][p.bg], `${theme} --${p.bg}`).toBeDefined();
      }
    }
  });

  it('the real tokens pass every required pairing', () => {
    const failed = checkPairs(tokens).filter((r) => !r.ok);
    expect(failed.map((r) => `${r.theme} ${r.fg} on ${r.bg} ${r.ratio.toFixed(2)}`)).toEqual([]);
  });

  it('fails text that is too light (planted fault)', () => {
    const bad = structuredClone(tokens);
    bad.light.muted = '#9a9385';
    const failed = checkPairs(bad).filter((r) => !r.ok);
    expect(failed.length).toBeGreaterThan(0);
    expect(failed.every((r) => r.theme === 'light' && r.fg === 'muted' && r.min === TEXT)).toBe(true);
  });

  it('fails white marks on the light dark-mode feedback colours (the bug DS1 fixed)', () => {
    const bad = structuredClone(tokens);
    bad.dark['correct-ink'] = '#ffffff';
    const failed = checkPairs(bad).filter((r) => !r.ok);
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({ theme: 'dark', fg: 'correct-ink', bg: 'correct', min: UI });
  });

  it('fails a pairing whose token is missing', () => {
    const bad = structuredClone(tokens);
    delete bad.dark['accent-wash'];
    const failed = checkPairs(bad).filter((r) => !r.ok);
    expect(failed.some((r) => r.missing === 'accent-wash')).toBe(true);
  });

  it('never fails an exempt pairing', () => {
    const bad = structuredClone(tokens);
    bad.light['disabled-ink'] = bad.light['surface-sunk'];
    expect(checkPairs(bad).filter((r) => !r.ok)).toEqual([]);
  });
});
