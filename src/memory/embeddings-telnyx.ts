import type { EmbeddingProvider, EmbeddingProviderOptions } from "./embeddings.js";
import { requireApiKey, resolveApiKeyForProvider } from "../agents/model-auth.js";

export type TelnyxEmbeddingClient = {
  baseUrl: string;
  headers: Record<string, string>;
  model: string;
};

export const DEFAULT_TELNYX_EMBEDDING_MODEL = "thenlper/gte-large";
const DEFAULT_TELNYX_BASE_URL = "https://api.telnyx.com/v2/ai/openai";

export const TELNYX_MAX_INPUT_TOKENS: Record<string, number> = {
  "thenlper/gte-large": 512,
  "intfloat/multilingual-e5-large": 512,
};

export function normalizeTelnyxModel(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) {
    return DEFAULT_TELNYX_EMBEDDING_MODEL;
  }
  if (trimmed.startsWith("telnyx/")) {
    return trimmed.slice("telnyx/".length);
  }
  return trimmed;
}

export async function createTelnyxEmbeddingProvider(
  options: EmbeddingProviderOptions,
): Promise<{ provider: EmbeddingProvider; client: TelnyxEmbeddingClient }> {
  const client = await resolveTelnyxEmbeddingClient(options);
  const url = `${client.baseUrl.replace(/\/$/, "")}/embeddings`;

  const embed = async (input: string[]): Promise<number[][]> => {
    if (input.length === 0) {
      return [];
    }
    const body = {
      model: client.model,
      input,
    };

    const res = await fetch(url, {
      method: "POST",
      headers: client.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`telnyx embeddings failed: ${res.status} ${text}`);
    }
    const payload = (await res.json()) as {
      data?: Array<{ embedding?: number[] }>;
    };
    const data = payload.data ?? [];
    return data.map((entry) => entry.embedding ?? []);
  };

  return {
    provider: {
      id: "telnyx",
      model: client.model,
      maxInputTokens: TELNYX_MAX_INPUT_TOKENS[client.model] ?? 512,
      embedQuery: async (text) => {
        const [vec] = await embed([text]);
        return vec ?? [];
      },
      embedBatch: async (texts) => embed(texts),
    },
    client,
  };
}

export async function resolveTelnyxEmbeddingClient(
  options: EmbeddingProviderOptions,
): Promise<TelnyxEmbeddingClient> {
  const remote = options.remote;
  const remoteApiKey = remote?.apiKey?.trim();
  const remoteBaseUrl = remote?.baseUrl?.trim();

  const apiKey = remoteApiKey
    ? remoteApiKey
    : requireApiKey(
        await resolveApiKeyForProvider({
          provider: "telnyx",
          cfg: options.config,
          agentDir: options.agentDir,
        }),
        "telnyx",
      );

  const providerConfig = options.config.models?.providers?.telnyx;
  const baseUrl = remoteBaseUrl || providerConfig?.baseUrl?.trim() || DEFAULT_TELNYX_BASE_URL;
  const headerOverrides = Object.assign({}, providerConfig?.headers, remote?.headers);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    ...headerOverrides,
  };
  const model = normalizeTelnyxModel(options.model);
  return { baseUrl, headers, model };
}
