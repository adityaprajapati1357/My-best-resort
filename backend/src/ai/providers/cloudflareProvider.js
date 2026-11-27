const DEFAULT_MODEL = '@cf/qwen/qwen3.8-27b';
const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4/accounts';

function getProviderConfig() {
  const accountId = String(process.env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(process.env.CLOUDFLARE_API_TOKEN || '').trim();
  const model = String(process.env.CLOUDFLARE_AI_MODEL || DEFAULT_MODEL).trim();

  if (!accountId || !apiToken) {
    const error = new Error('AI provider is not configured. Add Cloudflare credentials to backend/.env.');
    error.status = 503;
    throw error;
  }
  if (!/^[a-z0-9_-]+$/i.test(accountId)) {
    const error = new Error('Cloudflare account configuration is invalid.');
    error.status = 503;
    throw error;
  }
  if (!/^@cf\/[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(model)) {
    const error = new Error('Cloudflare model configuration is invalid.');
    error.status = 503;
    throw error;
  }
  return { accountId, apiToken, model };
}

/**
 * Provider adapter: the rest of the assistant does not depend on Cloudflare's URL
 * or response format. A different provider can implement this same function.
 */
export async function runCloudflareModel({ messages, tools = [], timeoutMs = 60000 }) {
  const { accountId, apiToken, model } = getProviderConfig();
  const url = `${CLOUDFLARE_API_BASE}/${accountId}/ai/run/${model}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages,
        ...(tools.length ? { tools } : {}),
        max_completion_tokens: Number(process.env.ASSISTANT_MAX_OUTPUT_TOKENS) || 350,
        temperature: 0.35,
        reasoning_effort: 'low',
      }),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.success === false) {
      const providerMessage = payload?.errors?.[0]?.message || payload?.error || `Cloudflare returned HTTP ${response.status}.`;
      const error = new Error(String(providerMessage).slice(0, 300));
      error.status = response.status === 429 ? 429 : 502;
      error.provider = 'cloudflare';
      throw error;
    }

    return payload?.result ?? payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('AI provider request timed out.');
      timeoutError.status = 504;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export { DEFAULT_MODEL };
