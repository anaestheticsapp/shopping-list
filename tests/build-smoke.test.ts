import { describe, expect, it } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from '../scripts/build';

const ROOT = resolve(import.meta.dir, '..');
const TEST_OUT = join(ROOT, 'dist');

describe('Bun build pipeline', () => {
  it('outputs content-hashed JS/CSS, subpath-safe HTML, Android PWA manifest, icons, and versioned SW', async () => {
    await build({ outDir: TEST_OUT });

    const rootEntries = readdirSync(TEST_OUT);
    const mainJs = rootEntries.find((f) => /^main\.[a-z0-9]+\.js$/i.test(f));
    const tokensCss = rootEntries.find((f) => /^tokens\.[0-9a-f]{8}\.css$/.test(f));

    expect(mainJs).toBeDefined();
    expect(tokensCss).toBeDefined();
    expect(existsSync(join(TEST_OUT, 'main.js'))).toBe(false);
    expect(existsSync(join(TEST_OUT, 'tokens.css'))).toBe(false);

    const expectedStatic = [
      'index.html',
      'manifest.webmanifest',
      'sw.js',
      'icons/icon.svg',
      'icons/icon-192.png',
      'icons/icon-512.png',
      'icons/icon-512-maskable.png',
    ];

    for (const rel of expectedStatic) {
      expect(existsSync(join(TEST_OUT, rel))).toBe(true);
    }

    const html = readFileSync(join(TEST_OUT, 'index.html'), 'utf8');
    expect(html).toContain(`src="./${mainJs}"`);
    expect(html).toContain(`href="./${tokensCss}"`);
    expect(html).toContain('href="./manifest.webmanifest"');
    expect(html).toContain('href="./icons/icon.svg"');
    expect(html).toContain('name="color-scheme" content="dark"');
    expect(html).not.toContain('apple-touch-icon');
    expect(html).not.toContain('src="/main');

    const manifest = JSON.parse(readFileSync(join(TEST_OUT, 'manifest.webmanifest'), 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0d1015');
    expect(manifest.background_color).toBe('#0d1015');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    const sw = readFileSync(join(TEST_OUT, 'sw.js'), 'utf8');
    expect(sw).not.toContain('__CACHE_NAME__');
    expect(sw).not.toContain('__PRECACHE_URLS__');
    expect(sw).toMatch(/shopping-list-[0-9a-f]{12}/);
    expect(sw).toContain(`"./${mainJs}"`);
    expect(sw).toContain(`"./${tokensCss}"`);
    expect(sw).toContain('"./manifest.webmanifest"');
    expect(sw).toContain('"./icons/icon-192.png"');

    const js = readFileSync(join(TEST_OUT, mainJs!), 'utf8');
    expect(js).toContain('app-shell');
    expect(js).toContain('shopping-list-view');
    expect(js).toContain('cooking-view');
  });
});
