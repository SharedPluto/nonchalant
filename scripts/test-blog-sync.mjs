import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadMarkdownArticles,
  normalizeShopifyArticle,
  normalizeShopifyHtml,
} from './blog-sync-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dirty = normalizeShopifyHtml(`
  <script>alert('remove')</script>
  <figure style="width: 20px"><img src="https://cdn.shopify.com/s/files/1/example/articles/photo.jpg?v=1" alt="A &quot;quoted&quot; look" style="width: 20px" onerror="alert('remove')" width="1200" height="800"><figcaption style="color:red">Campaign caption</figcaption></figure>
  <p><img src="/assets/editorial.jpg" alt="Second look"></p>
  <p><a href="javascript:alert('remove')">Unsafe link</a><a href="https://example.com">Safe link</a></p>
`);
assert.equal((dirty.match(/<figure\b/g) || []).length, 2, 'Each image should have exactly one figure.');
assert.equal((dirty.match(/<img\b/g) || []).length, 2);
assert(!dirty.includes('<script'));
assert(!dirty.includes('style='));
assert(!dirty.includes('onerror='));
assert(!dirty.includes('javascript:'));
assert(dirty.includes('<figcaption>Campaign caption</figcaption>'));
assert(dirty.includes('loading="lazy"'));
assert(dirty.includes('decoding="async"'));
assert(dirty.includes('srcset='));
assert(dirty.includes('target="_blank" rel="noopener noreferrer"'));

const normalized = normalizeShopifyArticle({
  title: 'Test article',
  handle: 'test-article',
  excerpt: 'A concise standfirst.',
  contentHtml: '<p>One two three.</p><figure><img src="https://cdn.shopify.com/s/files/1/example/articles/body.jpg" alt="Body"><figcaption>Body caption</figcaption></figure>',
  publishedAt: '2026-12-01T00:00:00Z',
  tags: ['culture'],
  author: { name: 'NonChalant' },
  image: { url: 'https://cdn.shopify.com/s/files/1/example/articles/hero.jpg', altText: 'Hero' },
});
assert.equal(normalized.slug, 'test-article');
assert.equal(normalized.heroAlt, 'Hero');
assert.equal(normalized.heroCaption, 'Body caption');
assert.equal(normalized.relatedProducts.length, 0, 'Shopify v1 articles must not guess related products.');
assert.equal(normalized.published, true);
assert.equal(normalized.readTime, '1 min read');

const backups = await loadMarkdownArticles(ROOT);
const publishedBackups = backups.filter(article => article.published);
assert(publishedBackups.some(article => article.slug === 'is-bape-making-a-comeback'));
assert(publishedBackups.some(article => article.slug === 'top-5-streetwear-collabs-you-didnt-know-happened'));
assert(backups.find(article => article.slug === 'jordan-1-sizing-guide')?.published === false);
assert.equal((publishedBackups.find(article => article.slug === 'is-bape-making-a-comeback')?.contentHtml.match(/<figure\b/g) || []).length, 5);

const generatedFiles = ['blog-articles.json', 'blog-sync-meta.json'].map(file => path.join(ROOT, 'src/generated', file));
const previous = generatedFiles.map(file => fs.existsSync(file) ? fs.readFileSync(file) : null);
try {
  execFileSync(process.execPath, ['scripts/sync-blog.mjs'], {
    cwd: ROOT,
    env: { ...process.env, BLOG_FORCE_MARKDOWN_FALLBACK: '1' },
    stdio: 'pipe',
  });
  const metadata = JSON.parse(fs.readFileSync(generatedFiles[1], 'utf8'));
  const articles = JSON.parse(fs.readFileSync(generatedFiles[0], 'utf8'));
  assert.equal(metadata.source, 'markdown');
  assert.equal(articles.length, 2);
  assert(!articles.some(article => article.slug === 'jordan-1-sizing-guide'));
} finally {
  generatedFiles.forEach((file, index) => {
    if (previous[index]) fs.writeFileSync(file, previous[index]);
    else if (fs.existsSync(file)) fs.unlinkSync(file);
  });
}

console.log('Blog normalization, backup, and forced-fallback checks passed.');
