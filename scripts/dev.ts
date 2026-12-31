import { watch } from 'node:fs';
import { existsSync } from 'node:fs';
import { join, normalize, resolve } from 'node:path';
import { build } from './build';

const ROOT_DIR = resolve(import.meta.dir, '..');
const DIST_DIR = join(ROOT_DIR, 'dist');
const SRC_DIR = join(ROOT_DIR, 'src');
const RECIPES_DIR = join(ROOT_DIR, 'recipes');

function parseArgs(argv: string[]) {
  const isDev = argv.includes('--dev');
  const baseArg = argv.find((arg) => arg.startsWith('--base='));
  const portArg = argv.find((arg) => arg.startsWith('--port='));

  let basePath = baseArg ? baseArg.slice('--base='.length) : '/';
  if (!basePath.startsWith('/')) basePath = `/${basePath}`;
  if (!basePath.endsWith('/')) basePath = `${basePath}/`;

  const port = portArg ? Number(portArg.slice('--port='.length)) : Number(process.env.PORT ?? 4173);

  return { isDev, basePath, port };
}

async function main() {
  const { isDev, basePath, port } = parseArgs(Bun.argv.slice(2));

  await build({ dev: isDev });

  if (isDev) {
    let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRebuild = (_event: string, filename: string | null) => {
      if (filename?.endsWith('recipes-data.generated.ts')) return;
      if (rebuildTimer) clearTimeout(rebuildTimer);
      rebuildTimer = setTimeout(async () => {
        try {
          await build({ dev: true });
          console.log('[dev] Rebuilt dist/');
        } catch (error) {
          console.error('[dev] Build failed:', error);
        }
      }, 100);
    };

    if (existsSync(SRC_DIR)) watch(SRC_DIR, { recursive: true }, scheduleRebuild);
    if (existsSync(RECIPES_DIR)) watch(RECIPES_DIR, { recursive: true }, scheduleRebuild);
  }

  const server = Bun.serve({
    port,
    async fetch(req) {
      const url = new URL(req.url);
      let pathname = url.pathname;

      if (basePath !== '/') {
        if (pathname === basePath.slice(0, -1)) {
          return Response.redirect(new URL(basePath, url), 302);
        }
        if (!pathname.startsWith(basePath)) {
          return new Response('Not Found', { status: 404 });
        }
        pathname = pathname.slice(basePath.length - 1);
      }

      if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
      }

      const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const filePath = join(DIST_DIR, safePath);
      if (!filePath.startsWith(DIST_DIR)) {
        return new Response('Forbidden', { status: 403 });
      }

      const file = Bun.file(filePath);
      if (await file.exists()) {
        return new Response(file);
      }

      return new Response('Not Found', { status: 404 });
    },
  });

  console.log(
    `[${isDev ? 'dev' : 'preview'}] Serving dist/ at http://localhost:${server.port}${basePath}`,
  );
}

main();
