import { createHmac, timingSafeEqual } from 'node:crypto';

const ARTICLE_TOPICS = new Set([
  'articles/create',
  'articles/update',
  'articles/delete',
]);

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function signaturesMatch(rawBody, suppliedSignature, secret) {
  if (!suppliedSignature || !/^[A-Za-z0-9+/]+={0,2}$/.test(suppliedSignature)) return false;
  const expected = createHmac('sha256', secret).update(rawBody, 'utf8').digest();
  const supplied = Buffer.from(suppliedSignature, 'base64');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function handleArticleWebhook(request, env = process.env, deploy = fetch) {
  const secret = env.SHOPIFY_WEBHOOK_SECRET;
  const deployHook = env.VERCEL_DEPLOY_HOOK_URL;
  const expectedShop = (env.SHOPIFY_STORE_DOMAIN || env.VITE_SHOPIFY_STORE_DOMAIN || '').toLowerCase();
  if (!secret || !deployHook || !expectedShop) return json(503, { ok: false, error: 'Webhook is not configured.' });

  const rawBody = await request.text();
  const signature = request.headers.get('x-shopify-hmac-sha256') || '';
  if (!signaturesMatch(rawBody, signature, secret)) return json(401, { ok: false, error: 'Invalid signature.' });

  const shop = (request.headers.get('x-shopify-shop-domain') || '').toLowerCase();
  if (shop !== expectedShop) return json(401, { ok: false, error: 'Unexpected shop.' });

  const topic = request.headers.get('x-shopify-topic') || '';
  if (!ARTICLE_TOPICS.has(topic)) return json(400, { ok: false, error: 'Unsupported topic.' });

  try {
    JSON.parse(rawBody);
  } catch {
    return json(400, { ok: false, error: 'Invalid JSON.' });
  }

  try {
    const response = await deploy(deployHook, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return json(502, { ok: false, error: 'Deploy hook was not accepted.' });
  } catch {
    return json(502, { ok: false, error: 'Deploy hook could not be reached.' });
  }

  return json(202, { ok: true });
}

export async function POST(request) {
  return handleArticleWebhook(request);
}
