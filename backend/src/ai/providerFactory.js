import { runCloudflareModel } from './providers/cloudflareProvider.js';

const PROVIDERS = {
  cloudflare: runCloudflareModel,
};

/** Shared interface used by assistantService. Add another adapter here to switch providers. */
export function runAssistantModel(options) {
  const providerName = String(process.env.AI_PROVIDER || 'cloudflare').trim().toLowerCase();
  const provider = PROVIDERS[providerName];
  if (!provider) {
    const error = new Error(`AI provider "${providerName}" is not implemented.`);
    error.status = 503;
    throw error;
  }
  return provider(options);
}

export function getActiveProviderName() {
  return String(process.env.AI_PROVIDER || 'cloudflare').trim().toLowerCase();
}
