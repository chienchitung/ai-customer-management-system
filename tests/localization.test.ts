import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { t, translations } from '../localization';

const root = resolve(__dirname, '..');
const keys = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
const sources = (dir: string): string[] => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? sources(p) : /\.tsx?$/.test(f) ? [p] : [];
});

describe('translations', () => {
  it('have the same keys in English and Chinese', () => {
    expect(keys(translations.zh).sort()).toEqual(keys(translations.en).sort());
  });

  it('exist for every literal key the interface uses', () => {
    const missing = ['components', 'hooks'].flatMap(d => sources(join(root, d))).flatMap(file =>
      [...readFileSync(file, 'utf8').matchAll(/\btf?\('([\w.]+)'/g)].map(m => m[1]).filter(k => !k.endsWith('.') && t(k, 'zh') === k).map(k => `${file}: ${k}`));
    expect(missing).toEqual([]);
  });
});
