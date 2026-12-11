import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const API_VERSION = '2025-01';
const DEFAULT_BLOG_HANDLE = 'news';

export function decodeEntities(value = '') {
  return String(value)
    .replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi, (match, entity) => {
      const normalized = entity.toLowerCase();
      if (normalized === 'amp') return '&';
      if (normalized === 'quot') return '"';
      if (normalized === 'apos') return "'";
      if (normalized === 'lt') return '<';
      if (normalized === 'gt') return '>';
      if (normalized === 'nbsp') return ' ';
      if (normalized.startsWith('#x')) return String.fromCodePoint(Number.parseInt(normalized.slice(2), 16));
      if (normalized.startsWith('#')) return String.fromCodePoint(Number.parseInt(normalized.slice(1), 10));
      return match;
    });
}

export function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function plainText(value = '') {
  return decodeEntities(String(value).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function shortened(value, limit = 160) {
  const text = String(value).replace(/\s+/g, ' ').trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 1).replace(/\s+\S*$/, '')}…`;
}

function safeUrl(value = '') {
  const url = decodeEntities(value).trim();
  if (/^(?:javascript|vbscript|data):/i.test(url)) return '';
  return url;
}

function shopifyImage(url, width) {
  if (!url.includes('cdn.shopify.com')) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.set('width', String(width));
    return parsed.toString();
  } catch {
    return url;
  }
}

function imageSrcSet(url, widths) {
  if (!url.includes('cdn.shopify.com')) return '';
  return widths.map(width => `${escapeHtml(shopifyImage(url, width))} ${width}w`).join(', ');
}

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))?.[2] || '';
}

function normalizeImage(tag, wide = false) {
  const src = safeUrl(attribute(tag, 'src'));
  if (!src) return '';
  const widths = wide ? [680, 960, 1200, 1600] : [480, 680, 960, 1200];
  const srcset = imageSrcSet(src, widths);
  const sizes = wide ? '(max-width: 768px) 100vw, 1080px' : '(max-width: 768px) calc(100vw - 48px), 680px';
  const width = Number.parseInt(attribute(tag, 'width'), 10);
  const height = Number.parseInt(attribute(tag, 'height'), 10);
  const dimensions = width > 0 && height > 0 ? ` width="${width}" height="${height}"` : '';
  return `<img src="${escapeHtml(src)}"${srcset ? ` srcset="${srcset}"` : ''} sizes="${sizes}" alt="${escapeHtml(decodeEntities(attribute(tag, 'alt')))}" loading="lazy" decoding="async"${dimensions}>`;
}

function sanitizeHtml(value) {
  return String(value)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|input)\b[^>]*\/?>/gi, '')
    .replace(/\s(?:style|on[a-z]+)\s*=\s*(["']).*?\1/gi, '')
    .replace(/\s(?:href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data):.*?\1/gi, '');
}

export function normalizeShopifyHtml(value = '') {
  let html = sanitizeHtml(value);

  const figures = [];
  html = html.replace(/<figure\b([^>]*)>([\s\S]*?)<\/figure>/gi, (_match, attributes, inner) => {
    const wide = /article-figure--full|\bwide\b|data-wide\s*=\s*(["'])(?:true|1)\1/i.test(attributes);
    const normalizedInner = inner
      .replace(/<img\b[^>]*>/gi, tag => normalizeImage(tag, wide))
      .replace(/<figcaption\b[^>]*>/gi, '<figcaption>');
    const placeholder = `%%ARTICLE_FIGURE_${figures.length}%%`;
    figures.push(`<figure class="article-figure${wide ? ' article-figure--full' : ''}">${normalizedInner}</figure>`);
    return placeholder;
  });

  html = html.replace(/<img\b[^>]*>/gi, tag => `<figure class="article-figure">${normalizeImage(tag)}</figure>`);
  html = html.replace(/%%ARTICLE_FIGURE_(\d+)%%/g, (_match, index) => figures[Number(index)]);
  html = html.replace(/<p\b[^>]*>\s*(<figure\b[\s\S]*?<\/figure>)\s*<\/p>/gi, '$1');

  html = html.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (...args) => {
    const [match, , inner] = args;
    const href = safeUrl(attribute(match, 'href'));
    if (!href) return inner;
    const external = /^https?:\/\//i.test(href);
    return `<a href="${escapeHtml(href)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${inner}</a>`;
  });

  return html.trim();
}

export async function loadMarkdownArticles(root) {
  const parserSource = fs.readFileSync(path.join(root, 'src/lib/blog/markdown.ts'), 'utf8');
  const parserModule = ts.transpileModule(parserSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { parseArticle } = await import(`data:text/javascript;base64,${Buffer.from(parserModule).toString('base64')}`);
  const directory = path.join(root, 'src/content/blog');
  return fs.readdirSync(directory)
    .filter(file => file.endsWith('.md'))
    .map(file => parseArticle(
      fs.readFileSync(path.join(directory, file), 'utf8'),
      file.replace(/\.md$/, '').replace(/^_/, ''),
    ))
    .filter(Boolean);
}

function configFromSource(root, name) {
  const source = fs.readFileSync(path.join(root, 'src/lib/shopify/client.ts'), 'utf8');
  return source.match(new RegExp(`${name}\\s*=\\s*'([^']+)'`))?.[1];
}

async function storefront(root, query, variables = {}) {
  const storeDomain = process.env.SHOPIFY_STORE_DOMAIN
    || process.env.VITE_SHOPIFY_STORE_DOMAIN
    || configFromSource(root, 'SHOPIFY_STORE_DOMAIN');
  const storefrontToken = process.env.SHOPIFY_STOREFRONT_TOKEN
    || process.env.VITE_SHOPIFY_STOREFRONT_TOKEN
    || configFromSource(root, 'SHOPIFY_STOREFRONT_TOKEN');
  if (!storeDomain || !storefrontToken) throw new Error('Shopify Storefront configuration is unavailable.');

  const response = await fetch(`https://${storeDomain}/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Storefront-Access-Token': storefrontToken,
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`Shopify returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (payload.errors) throw new Error(`Shopify GraphQL error: ${JSON.stringify(payload.errors)}`);
  return payload.data;
}

const ARTICLES_QUERY = `
query SyncJournalArticles($blogHandle: String!, $after: String) {
  blog(handle: $blogHandle) {
    articles(first: 100, after: $after, sortKey: PUBLISHED_AT, reverse: true) {
      pageInfo { hasNextPage endCursor }
      edges {
        node {
          id title handle excerpt contentHtml publishedAt tags
          author { name }
          image { url altText width height }
        }
      }
    }
  }
}`;

export async function fetchShopifyArticles(root) {
  const blogHandle = process.env.SHOPIFY_BLOG_HANDLE || DEFAULT_BLOG_HANDLE;
  const nodes = [];
  let after = null;
  let hasNextPage = true;
  while (hasNextPage) {
    const data = await storefront(root, ARTICLES_QUERY, { blogHandle, after });
    const connection = data.blog?.articles;
    if (!connection) throw new Error(`Shopify blog "${blogHandle}" was not found.`);
    nodes.push(...connection.edges.map(edge => edge.node));
    hasNextPage = connection.pageInfo.hasNextPage;
    after = connection.pageInfo.endCursor;
  }
  return nodes;
}

export function normalizeShopifyArticle(node, backup = null) {
  if (!node?.title || !node?.handle || !node?.publishedAt || !node?.contentHtml) {
    throw new Error(`Shopify article is missing required content: ${node?.handle || node?.id || 'unknown'}.`);
  }
  if (Number.isNaN(Date.parse(node.publishedAt))) throw new Error(`${node.handle}: invalid publication date.`);

  const contentHtml = normalizeShopifyHtml(node.contentHtml);
  const plainContent = plainText(contentHtml);
  const firstBodyImage = safeUrl(node.contentHtml.match(/<img\b[^>]*\bsrc=(["'])(.*?)\1/i)?.[2] || '');
  const heroImage = safeUrl(node.image?.url || '') || firstBodyImage;
  if (!heroImage) throw new Error(`${node.handle}: a hero or body image is required.`);
  if (!plainContent) throw new Error(`${node.handle}: article body is empty.`);

  const firstCaption = plainText(node.contentHtml.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i)?.[1] || '');
  const excerpt = String(node.excerpt || '').trim();
  const standfirst = excerpt || backup?.standfirst || shortened(plainContent, 180);
  const minutes = Math.max(1, Math.ceil(plainContent.split(' ').filter(Boolean).length / 200));

  return {
    title: node.title,
    slug: node.handle,
    date: node.publishedAt,
    author: node.author?.name || backup?.author || 'NonChalant',
    standfirst,
    seoTitle: backup?.seoTitle || `${node.title} | NonChalant Journal`,
    seoDescription: shortened(excerpt || plainContent),
    heroImage,
    heroAlt: node.image?.altText || backup?.heroAlt || node.title,
    heroCaption: backup?.heroCaption || firstCaption,
    tags: Array.isArray(node.tags) ? node.tags : [],
    relatedProducts: [],
    published: true,
    readTime: `${minutes} min read`,
    contentHtml,
    plainContent,
  };
}
