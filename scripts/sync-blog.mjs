import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  fetchShopifyArticles,
  loadMarkdownArticles,
  normalizeShopifyArticle,
} from './blog-sync-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_DIRECTORY = path.join(ROOT, 'src/generated');
const ARTICLES_FILE = path.join(OUTPUT_DIRECTORY, 'blog-articles.json');
const META_FILE = path.join(OUTPUT_DIRECTORY, 'blog-sync-meta.json');

function newestFirst(articles) {
  return articles.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

function assertUniqueSlugs(articles) {
  const seen = new Set();
  for (const article of articles) {
    if (seen.has(article.slug)) throw new Error(`Duplicate article slug: ${article.slug}`);
    seen.add(article.slug);
  }
}

const markdownArticles = await loadMarkdownArticles(ROOT);
const publishedBackups = markdownArticles.filter(article => article.published);
let articles;
let source;
let warning = null;

if (process.env.BLOG_FORCE_MARKDOWN_FALLBACK === '1') {
  articles = publishedBackups;
  source = 'markdown';
  console.log('[blog] Forced Markdown fallback selected.');
} else {
  try {
    const shopifyArticles = await fetchShopifyArticles(ROOT);
    const backupsBySlug = new Map(publishedBackups.map(article => [article.slug, article]));
    articles = shopifyArticles.map(article => normalizeShopifyArticle(article, backupsBySlug.get(article.handle)));
    source = 'shopify';
    if (articles.length === 0) throw new Error('Shopify returned no published News articles.');
  } catch (error) {
    articles = publishedBackups;
    source = 'markdown';
    warning = error instanceof Error ? error.message : String(error);
    console.warn(`[blog] Shopify sync failed; using Markdown backups. ${warning}`);
  }
}

newestFirst(articles);
assertUniqueSlugs(articles);
if (articles.length === 0) throw new Error('No published Journal articles are available from either source.');

fs.mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
fs.writeFileSync(ARTICLES_FILE, `${JSON.stringify(articles, null, 2)}\n`);
fs.writeFileSync(META_FILE, `${JSON.stringify({
  source,
  articleCount: articles.length,
  slugs: articles.map(article => article.slug),
  generatedAt: new Date().toISOString(),
  ...(warning ? { warning } : {}),
}, null, 2)}\n`);

console.log(`[blog] Generated ${articles.length} published article${articles.length === 1 ? '' : 's'} from ${source === 'shopify' ? 'Shopify News' : 'Markdown backups'}.`);
