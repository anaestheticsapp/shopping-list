import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import {
  copyHashedAsset,
  generateRecipesModule,
  rewriteHtmlAssetLinks,
  stampServiceWorker,
} from '../libs/pwa-build';

export interface BuildOptions {
  dev?: boolean;
  outDir?: string;
  recipesDir?: string;
}

const ROOT_DIR = resolve(import.meta.dir, '..');
const SRC_DIR = join(ROOT_DIR, 'src');
const PWA_DIR = join(SRC_DIR, 'pwa');
const DEFAULT_RECIPES_DIR = join(ROOT_DIR, 'recipes');
const GENERATED_RECIPES_FILE = join(SRC_DIR, 'recipes', 'recipes-data.generated.ts');

const ICON_FILES = ['icon.svg', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png'] as const;

export async function build(options: BuildOptions = {}): Promise<void> {
  const isDev = options.dev ?? false;
  const outDir = options.outDir ?? join(ROOT_DIR, 'dist');
  const recipesDir = options.recipesDir ?? DEFAULT_RECIPES_DIR;

  await generateRecipesModule(recipesDir, GENERATED_RECIPES_FILE);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(join(outDir, 'icons'), { recursive: true });

  const result = await Bun.build({
    entrypoints: [join(SRC_DIR, 'main.ts')],
    outdir: outDir,
    target: 'browser',
    format: 'esm',
    naming: '[name].[hash].[ext]',
    minify: !isDev,
    sourcemap: isDev ? 'linked' : 'none',
  });

  if (!result.success) {
    const messages = result.logs.map((log) => log.message).join('\n');
    throw new Error(`Bun.build failed:\n${messages}`);
  }

  const entryOutput = result.outputs.find((output) => output.kind === 'entry-point');
  if (!entryOutput) {
    throw new Error('Bun.build did not produce an entry-point JS output.');
  }
  const mainJsFile = basename(entryOutput.path);

  const tokensCssFile = await copyHashedAsset(
    join(SRC_DIR, 'styles', 'tokens.css'),
    outDir,
    'tokens',
    'css',
  );

  const htmlTemplate = await readFile(join(SRC_DIR, 'index.html'), 'utf8');
  const builtHtml = rewriteHtmlAssetLinks(htmlTemplate, {
    mainJs: mainJsFile,
    tokensCss: tokensCssFile,
  });
  await writeFile(join(outDir, 'index.html'), builtHtml, 'utf8');

  await copyFile(join(PWA_DIR, 'manifest.webmanifest'), join(outDir, 'manifest.webmanifest'));

  for (const icon of ICON_FILES) {
    await copyFile(join(PWA_DIR, 'icons', icon), join(outDir, 'icons', icon));
  }

  const precacheFiles = [
    'index.html',
    mainJsFile,
    tokensCssFile,
    'manifest.webmanifest',
    ...ICON_FILES.map((icon) => `icons/${icon}`),
  ];

  await stampServiceWorker(outDir, join(PWA_DIR, 'sw.template.js'), precacheFiles);
}

if (import.meta.main) {
  const isDev = Bun.argv.includes('--dev');
  await build({ dev: isDev });
  console.log(`Built dist/ (${isDev ? 'dev' : 'production'})`);
}
