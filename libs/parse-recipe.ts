import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { cleanItemName, normalizeItemKey } from '../src/state/normalize';
import type { Recipe } from '../src/state/types';

const FRONTMATTER_REGEX = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/;

const BLOCKED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'option',
  'link',
  'meta',
  'base',
  'template',
  'noscript',
]);

const ALLOWED_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'br',
  'hr',
  'ul',
  'ol',
  'li',
  'strong',
  'b',
  'em',
  'i',
  'code',
  'pre',
  'blockquote',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'a',
  'del',
  's',
  'span',
  'div',
  'img',
]);

function isSafeUrl(url: string, allowHash: boolean): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (allowHash && trimmed.startsWith('#')) return true;
  if (trimmed.startsWith('./') || trimmed.startsWith('../') || trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function sanitizeRecipeHtml(rawHtml: string): string {
  const rewriter = new HTMLRewriter().on('*', {
    element(el) {
      const tag = el.tagName.toLowerCase();
      if (BLOCKED_TAGS.has(tag)) {
        el.remove();
        return;
      }

      if (!ALLOWED_TAGS.has(tag)) {
        el.removeAndKeepContent();
        return;
      }

      const attrs: Array<[string, string]> = [];
      for (const [name, value] of el.attributes) {
        attrs.push([name, value]);
      }

      for (const [name] of attrs) {
        el.removeAttribute(name);
      }

      if (tag === 'a') {
        const href = attrs.find(([name]) => name.toLowerCase() === 'href')?.[1];
        if (href && isSafeUrl(href, true)) {
          el.setAttribute('href', href.trim());
          if (href.trim().startsWith('http://') || href.trim().startsWith('https://')) {
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          }
        }
      } else if (tag === 'img') {
        const src = attrs.find(([name]) => name.toLowerCase() === 'src')?.[1];
        const alt = attrs.find(([name]) => name.toLowerCase() === 'alt')?.[1];
        if (src && isSafeUrl(src, false)) {
          el.setAttribute('src', src.trim());
          el.setAttribute('loading', 'lazy');
          if (alt) el.setAttribute('alt', alt);
        } else {
          el.remove();
        }
      } else if (tag === 'th' || tag === 'td') {
        const align = attrs.find(([name]) => name.toLowerCase() === 'align')?.[1];
        if (align === 'left' || align === 'center' || align === 'right') {
          el.setAttribute('align', align);
        }
      }
    },
  });

  return rewriter.transform(rawHtml).trim();
}

export function parseRecipeMarkdown(slug: string, rawContent: string): Recipe {
  const match = FRONTMATTER_REGEX.exec(rawContent.trimStart());
  if (!match) {
    throw new Error(`Recipe "${slug}" is missing YAML frontmatter (expected leading --- block).`);
  }

  const [, frontmatterRaw = '', bodyRaw = ''] = match;

  let parsed: unknown;
  try {
    parsed = Bun.YAML.parse(frontmatterRaw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Recipe "${slug}" has invalid YAML frontmatter: ${message}`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Recipe "${slug}" frontmatter must be a YAML mapping with "title" and "shopping".`);
  }

  const record = parsed as Record<string, unknown>;
  const rawTitle = record.title;
  if (typeof rawTitle !== 'string' || !cleanItemName(rawTitle)) {
    throw new Error(`Recipe "${slug}" must define a non-empty string "title" in YAML frontmatter.`);
  }

  const rawShopping = record.shopping;
  if (!Array.isArray(rawShopping)) {
    throw new Error(`Recipe "${slug}" must define a "shopping" list array in YAML frontmatter.`);
  }

  const seen = new Set<string>();
  const shopping: string[] = [];
  for (const entry of rawShopping) {
    if (typeof entry !== 'string') {
      throw new Error(`Recipe "${slug}" has a non-string entry in "shopping": ${String(entry)}`);
    }
    const cleaned = cleanItemName(entry);
    if (!cleaned) continue;
    const key = normalizeItemKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    shopping.push(cleaned);
  }

  const renderedHtml = Bun.markdown.html(bodyRaw);
  const bodyHtml = sanitizeRecipeHtml(renderedHtml);

  return {
    slug,
    title: cleanItemName(rawTitle),
    shopping,
    bodyHtml,
  };
}

export async function compileRecipesDir(recipesDir: string): Promise<Recipe[]> {
  if (!existsSync(recipesDir)) {
    return [];
  }

  const entries = await readdir(recipesDir, { withFileTypes: true });
  const mdFiles = entries
    .filter((entry) => entry.isFile() && extname(entry.name).toLowerCase() === '.md')
    .map((entry) => entry.name)
    .sort();

  const recipes: Recipe[] = [];
  for (const fileName of mdFiles) {
    const slug = basename(fileName, extname(fileName));
    const raw = await readFile(join(recipesDir, fileName), 'utf8');
    recipes.push(parseRecipeMarkdown(slug, raw));
  }

  recipes.sort((a, b) => a.title.localeCompare(b.title));
  return recipes;
}
