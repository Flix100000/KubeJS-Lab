import { describe, expect, it } from 'vitest';
import { classify, sharePathProblem, unwrapSharePath } from './share';

const bytes = (s: string) => new TextEncoder().encode(s);

describe('sharePathProblem', () => {
  it('lets scripts, data and assets through', () => {
    expect(sharePathProblem('server_scripts/rules.js')).toBeNull();
    expect(sharePathProblem('data/kubejs/loot_table/x.json')).toBeNull();
    expect(sharePathProblem('assets/kubejs/textures/item/ruby.png')).toBeNull();
    expect(sharePathProblem('assets/kubejs/sounds/song.ogg')).toBeNull();
    expect(sharePathProblem('assets/kubejs/textures/block/x.png.mcmeta')).toBeNull();
  });

  it('keeps config and everything else out', () => {
    expect(sharePathProblem('config/common.json')).toBe('path');
    expect(sharePathProblem('README.txt')).toBe('path');
  });

  it('refuses paths that climb out or are not clean', () => {
    for (const path of ['server_scripts/../config/x.json', '/server_scripts/a.js', 'server_scripts//a.js', 'server_scripts\\a.js', '../a.js', 'data/./a.json']) {
      expect(sharePathProblem(path), path).toBe('path');
    }
  });

  it('refuses names that break on Windows', () => {
    for (const path of ['server_scripts/CON.js', 'server_scripts/nul', 'server_scripts/com1.json', 'server_scripts/a:b.js', 'server_scripts/a?.js', 'server_scripts/x.js.', 'server_scripts/x.js ', 'server_scripts/a\0b.js', 'data/lpt1/x.json']) {
      expect(sharePathProblem(path), path).toBe('path');
    }
    for (const path of ['server_scripts/console.js', 'server_scripts/com10.js', 'server_scripts/connect.js']) {
      expect(sharePathProblem(path), path).toBeNull();
    }
  });

  it('refuses types it does not share, and pictures outside assets', () => {
    expect(sharePathProblem('server_scripts/tool.exe')).toBe('type');
    expect(sharePathProblem('data/x/picture.png')).toBe('type');
    expect(sharePathProblem('server_scripts/x')).toBe('type');
  });
});

describe('classify', () => {
  it('says what would happen to each file', () => {
    const existing = new Map([
      ['server_scripts/a.js', bytes('same')],
      ['server_scripts/b.js', bytes('old')],
    ]);
    const result = classify(
      [
        { path: 'server_scripts/a.js', data: bytes('same') },
        { path: 'server_scripts/b.js', data: bytes('new text') },
        { path: 'server_scripts/c.js', data: bytes('x') },
        { path: 'config/evil.json', data: bytes('x') },
      ],
      (p) => existing.get(p),
    );
    expect(result.map((r) => r.status)).toEqual(['same', 'changed', 'new', 'skipped']);
    expect(result[3].reason).toBe('path');
  });
});

describe('unwrapSharePath', () => {
  it('takes away a leading kubejs folder and nothing else', () => {
    expect(unwrapSharePath('kubejs/server_scripts/a.js')).toBe('server_scripts/a.js');
    expect(unwrapSharePath('server_scripts/a.js')).toBe('server_scripts/a.js');
    expect(unwrapSharePath('data/kubejs/loot_table/x.json')).toBe('data/kubejs/loot_table/x.json');
  });
});
