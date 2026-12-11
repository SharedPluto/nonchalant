import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handleArticleWebhook } from '../api/shopify-articles-webhook.js';

const env = {
  SHOPIFY_WEBHOOK_SECRET: 'test-only-webhook-secret',
  VERCEL_DEPLOY_HOOK_URL: 'https://api.vercel.com/v1/integrations/deploy/test-only',
  SHOPIFY_STORE_DOMAIN: 'example.myshopify.com',
};

function signature(body) {
  return createHmac('sha256', env.SHOPIFY_WEBHOOK_SECRET).update(body, 'utf8').digest('base64');
}

function request({
  body = JSON.stringify({ id: 12345 }),
  topic = 'articles/update',
  shop = env.SHOPIFY_STORE_DOMAIN,
  hmac,
} = {}) {
  return new Request('https://nonchalantstore.com/api/shopify-articles-webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Shopify-Hmac-Sha256': hmac ?? signature(body),
      'X-Shopify-Shop-Domain': shop,
      'X-Shopify-Topic': topic,
    },
    body,
  });
}

for (const topic of ['articles/create', 'articles/update', 'articles/delete']) {
  const calls = [];
  const response = await handleArticleWebhook(request({ topic }), env, async (...args) => {
    calls.push(args);
    return new Response(null, { status: 200 });
  });
  assert.equal(response.status, 202, `${topic} should be accepted.`);
  assert.equal(calls.length, 1, `${topic} should trigger one deployment.`);
  assert.equal(calls[0][0], env.VERCEL_DEPLOY_HOOK_URL);
  assert.equal(calls[0][1].method, 'POST');
}

for (const testCase of [
  { name: 'invalid signature', request: request({ hmac: 'aW52YWxpZA==' }), status: 401 },
  { name: 'wrong topic', request: request({ topic: 'products/update' }), status: 400 },
  { name: 'wrong shop domain', request: request({ shop: 'other.myshopify.com' }), status: 401 },
  { name: 'malformed JSON', request: request({ body: '{not-json' }), status: 400 },
]) {
  let deployCalls = 0;
  const response = await handleArticleWebhook(testCase.request, env, async () => {
    deployCalls += 1;
    return new Response(null, { status: 200 });
  });
  assert.equal(response.status, testCase.status, testCase.name);
  assert.equal(deployCalls, 0, `${testCase.name} must not trigger a deployment.`);
}

let missingConfigDeployCalls = 0;
const missingConfig = await handleArticleWebhook(request(), {}, async () => {
  missingConfigDeployCalls += 1;
  return new Response(null, { status: 200 });
});
assert.equal(missingConfig.status, 503);
assert.equal(missingConfigDeployCalls, 0);

const rejectedDeploy = await handleArticleWebhook(request(), env, async () => new Response(null, { status: 500 }));
assert.equal(rejectedDeploy.status, 502, 'A failed deploy hook should allow Shopify to retry.');

console.log('Webhook signature, topic, shop, payload, configuration, and deploy checks passed.');
