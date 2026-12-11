# NonChalant Journal content

Published articles in the Shopify **News** blog are the normal content source. Every development server and production build runs `npm run sync:blog`, which reads Shopify through the Storefront API, normalizes the article HTML, and generates `src/generated/blog-articles.json`. The generated files are build artifacts and are intentionally not committed.

Shopify articles automatically appear newest-first on `/blog`, receive a pre-rendered `/blog/<handle>` page with full metadata and Article JSON-LD, and are added to the sitemap. No React page or route needs to be created for a new article.

## Shopify publishing workflow

1. Create or edit the article in Shopify's News blog. Add its title, excerpt, body, hero image and alt text, tags, author, and publication date.
2. Publish it in Shopify. The next build fetches the published content; drafts are not returned as public Journal stories.
3. Review the resulting preview before approving a production deployment.
4. Updates and deletions also take effect on the next build. Syncing never edits or deletes anything in Shopify.

Shopify figures retain their captions. Editor inline styles and unsafe embeds are removed, body images receive responsive Shopify CDN sources and lazy loading, and read time is calculated from the body copy. In v1, Shopify articles do not receive automatically guessed “Shop the story” products. The local Markdown fallback can still retain explicitly assigned product handles.

## Automatic rebuild webhook

The endpoint is `POST /api/shopify-articles-webhook`. It accepts only `articles/create`, `articles/update`, and `articles/delete`. It verifies Shopify's HMAC-SHA256 signature over the exact raw request body and checks the shop domain before parsing JSON or calling the Vercel Deploy Hook.

An account holder must complete the private configuration:

1. In Vercel, add server-only values for `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_WEBHOOK_SECRET`, and `VERCEL_DEPLOY_HOOK_URL`. Use the real shop domain and the appropriate Shopify webhook signing secret. Create the Deploy Hook for the approved Git branch; do not commit its URL.
2. In Shopify admin, create JSON webhooks for all three article topics and point them to `https://nonchalantstore.com/api/shopify-articles-webhook`.
3. Send Shopify's test notification and make a controlled article edit. Confirm a new Vercel deployment, then check the article and sitemap. A deletion test should use a disposable article, not a live Journal story.

Rejected requests do not trigger deployments. Missing private configuration returns `503`; an unreachable or rejected Deploy Hook returns `502` so Shopify can retry.

## Markdown emergency backups

The `.md` files in this folder remain emergency backups. If Shopify is unavailable, returns an error, or has no published News articles, the build uses every backup with `published: true`. A warning identifies the fallback in the build log and `blog-sync-meta.json`.

To deliberately test or use the fallback:

```sh
BLOG_FORCE_MARKDOWN_FALLBACK=1 npm run build
npm run test:seo
```

To edit a backup, update its frontmatter and Markdown body, then run `npm run build` and `npm run test:seo`. The renderer supports paragraphs, H2/H3 headings, lists, blockquotes, links, and captioned images. Add landscape editorial images to `public/assets/blog/` or use an existing Shopify CDN URL. `relatedProducts` accepts live Shopify product handles only when explicitly assigned in Markdown.

Only files with `published: true` enter the fallback dataset. A published file with unfinished bracketed notes fails the build rather than going live accidentally. Do not add a second public source of truth for routine publishing: normal edits belong in Shopify.

## Verification

```sh
npm run test:blog   # HTML normalization, backups, fallback, and webhook rejection paths
npm run build       # Shopify sync, application build, and static route generation
npm run test:seo    # Static HTML, metadata, schemas, sitemap, and internal links
```

## Jordan 1 sizing guide

`jordan-1-sizing-guide.md` is the reserved, unpublished slot for Guide 1. Complete both fit notes, add its approved copy, hero, and metadata, then publish it deliberately. Its two fit notes were not available when this template was added, so it must remain unpublished until Bryan supplies them.
