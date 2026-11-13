import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compare, scanSource, scanTree } from '../../scripts/design/style-ratchet.mjs';

// DS2 (docs/design-system.md § 3): outside src/ui, one-off styles may only go down. These tests
// show each rule finds what it should and nothing else, that a rise or a drop is caught, and
// that the committed baseline matches the source as it stands.

describe('style ratchet', () => {
  it('counts each kind of one-off style', () => {
    const src = `
      <p className="text-[15px] text-muted">a</p>
      <div className="rounded-2xl rounded-md border">b</div>
      <button className="min-h-12 rounded-xl bg-accent font-medium text-accent-ink disabled:opacity-40">c</button>
      <button className={\`min-h-12 rounded-xl bg-wrong text-wrong-ink \${x}\`}>d</button>
      <svg width="1" />`;
    expect(scanSource(src)).toEqual({ 'text-size': 1, radius: 2, 'disabled-opacity': 1, 'button-recipe': 2, svg: 1 });
  });

  it('leaves the design system’s own vocabulary alone', () => {
    const src = `
      <p className="text-body text-ar-medium text-caption rounded-xl rounded-lg rounded-full">a</p>
      <span className="h-2.5 w-2.5 rounded-full bg-accent text-accent-ink">dot</span>
      <Button disabled>Check</Button>`;
    expect(scanSource(src)).toEqual({});
  });

  it('fails a new one-off style and a new file', () => {
    const { up, down } = compare({ 'a.tsx': { 'text-size': 3 }, 'new.tsx': { svg: 1 } }, { 'a.tsx': { 'text-size': 2 } });
    expect(up).toEqual([
      { file: 'a.tsx', rule: 'text-size', was: 2, now: 3 },
      { file: 'new.tsx', rule: 'svg', was: 0, now: 1 },
    ]);
    expect(down).toEqual([]);
  });

  it('asks for the baseline to be lowered when a screen improves, so the gain is kept', () => {
    const { up, down } = compare({ 'a.tsx': { 'text-size': 1 } }, { 'a.tsx': { 'text-size': 2, radius: 1 } });
    expect(up).toEqual([]);
    expect(down).toEqual([
      { file: 'a.tsx', rule: 'text-size', was: 2, now: 1 },
      { file: 'a.tsx', rule: 'radius', was: 1, now: 0 },
    ]);
  });

  it('the committed baseline matches the source, and src/ui and the gallery have none', () => {
    const counts = scanTree();
    const baseline = JSON.parse(readFileSync('scripts/design/style-baseline.json', 'utf8'));
    expect(compare(counts, baseline)).toEqual({ up: [], down: [] });
    expect(Object.keys(counts).filter((f) => f.startsWith('src/ui/') || f.startsWith('src/app/design/'))).toEqual([]);
  });
});
