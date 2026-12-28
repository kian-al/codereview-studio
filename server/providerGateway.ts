import { GoogleGenAI } from '@google/genai';
import type { AIProviderId, ReviewFinding } from '../src/types/models';

export interface ProviderConnectionResult {
  ok: boolean;
  message: string;
  latencyMs: number;
  mode: 'live' | 'local-http' | 'unconfigured';
}

export interface ProviderReviewRequest {
  providerId: AIProviderId;
  model: string;
  endpointUrl: string;
  apiKey?: string | null;
  systemPrompt: string;
  diffPayload: string;
}

export interface ProviderReviewResponse {
  summary: string;
  findings: Array<{
    title: string;
    severity: ReviewFinding['severity'];
    category: ReviewFinding['category'];
    filePath: string;
    lineNumber: number;
    explanation: string;
    impact: string;
    sourceEvidence: string;
    suggestedFix: string;
    confidence: number;
    cwe?: string;
    owasp?: string;
  }>;
  tokensUsed: number;
  estimatedCostUsd: number;
  providerMode: 'live-api' | 'local-http';
}

const CLOUD_HOST_ALLOWLIST: Record<string, string[]> = {
  openai: ['api.openai.com'],
  anthropic: ['api.anthropic.com'],
  gemini: ['generativelanguage.googleapis.com'],
};

const BLOCKED_METADATA_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal']);

export function validateProviderEndpoint(providerId: AIProviderId, endpointUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(endpointUrl);
  } catch {
    throw new Error(`Invalid endpoint URL: ${endpointUrl}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  if (BLOCKED_METADATA_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error('Endpoint host is blocked for security reasons.');
  }

  const allowlist = CLOUD_HOST_ALLOWLIST[providerId];
  if (allowlist && !allowlist.includes(parsed.hostname.toLowerCase())) {
    throw new Error(
      `Host '${parsed.hostname}' is not allowed for provider '${providerId}'. Expected: ${allowlist.join(', ')}`
    );
  }
  return parsed;
}

export async function testRealProviderConnection(params: {
  providerId: AIProviderId;
  model: string;
  endpointUrl: string;
  apiKey?: string | null;
}): Promise<ProviderConnectionResult> {
  const start = Date.now();

  if (params.providerId === 'gemini') {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        mode: 'unconfigured',
        message: 'GEMINI_API_KEY is not configured in server environment (Settings > Secrets).',
      };
    }
    try {
      const ai = new GoogleGenAI({
        apiKey: geminiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const interaction = await ai.interactions.create({
        model: params.model || 'gemini-helium',
        input: 'Reply with OK.',
        store: false,
      });
      const text = interaction.output_text?.trim() || 'OK';
      return {
        ok: true,
        latencyMs: Date.now() - start,
        mode: 'live',
        message: `Connected to Google Gemini (${params.model || 'gemini-helium'}): ${text.slice(0, 40)}`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        mode: 'live',
        message: `Gemini API check failed: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  let parsedUrl: URL;
  try {
    parsedUrl = validateProviderEndpoint(params.providerId, params.endpointUrl);
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      mode: 'unconfigured',
      message: err instanceof Error ? err.message : String(err),
    };
  }

  if ((params.providerId === 'openai' || params.providerId === 'anthropic') && !params.apiKey) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      mode: 'unconfigured',
      message: `No API key stored in secure vault for ${params.providerId}.`,
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const target =
      params.providerId === 'ollama'
        ? new URL('/api/tags', parsedUrl)
        : params.providerId === 'anthropic'
        ? new URL('/v1/models', parsedUrl)
        : new URL(parsedUrl.pathname.endsWith('/v1') ? `${parsedUrl.pathname}/models` : '/v1/models', parsedUrl);

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (params.apiKey) {
      if (params.providerId === 'anthropic') {
        headers['x-api-key'] = params.apiKey;
        headers['anthropic-version'] = '2023-06-01';
      } else {
        headers.Authorization = `Bearer ${params.apiKey}`;
      }
    }

    const res = await fetch(target, { method: 'GET', headers, signal: controller.signal });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        mode: params.providerId === 'ollama' || params.providerId === 'openai-compatible' ? 'local-http' : 'live',
        message: `Provider HTTP ${res.status} from ${target.host}`,
      };
    }
    return {
      ok: true,
      latencyMs,
      mode: params.providerId === 'ollama' || params.providerId === 'openai-compatible' ? 'local-http' : 'live',
      message: `Connected to ${params.providerId} (${target.host}) in ${latencyMs}ms`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      mode: params.providerId === 'ollama' || params.providerId === 'openai-compatible' ? 'local-http' : 'live',
      message: `Connection failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function invokeProviderReview(req: ProviderReviewRequest): Promise<ProviderReviewResponse> {
  if (req.providerId === 'gemini') {
    const geminiKey = process.env.GEMINI_API_KEY;
    if (!geminiKey) {
      throw new Error('GEMINI_API_KEY is not configured in server environment.');
    }
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const interaction = await ai.interactions.create({
      model: req.model || 'gemini-helium',
      system_instruction: req.systemPrompt,
      input: req.diffPayload,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            findings: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  severity: { type: 'string' },
                  category: { type: 'string' },
                  filePath: { type: 'string' },
                  lineNumber: { type: 'integer' },
                  explanation: { type: 'string' },
                  impact: { type: 'string' },
                  sourceEvidence: { type: 'string' },
                  suggestedFix: { type: 'string' },
                  confidence: { type: 'integer' },
                  cwe: { type: 'string' },
                  owasp: { type: 'string' },
                },
                required: ['title', 'severity', 'category', 'filePath', 'lineNumber', 'explanation', 'impact', 'sourceEvidence', 'suggestedFix', 'confidence'],
              },
            },
          },
          required: ['summary', 'findings'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{"summary":"Completed Gemini review.","findings":[]}';
    const parsed = JSON.parse(raw) as { summary?: string; findings?: ProviderReviewResponse['findings'] };
    const tokensUsed = Math.ceil((req.systemPrompt.length + req.diffPayload.length + raw.length) / 4);
    return {
      summary: parsed.summary || 'Completed AI review via Gemini.',
      findings: Array.isArray(parsed.findings) ? parsed.findings : [],
      tokensUsed,
      estimatedCostUsd: Number(((tokensUsed / 1_000_000) * 1.5).toFixed(4)),
      providerMode: 'live-api',
    };
  }

  const parsedUrl = validateProviderEndpoint(req.providerId, req.endpointUrl);

  if (req.providerId === 'anthropic') {
    if (!req.apiKey) throw new Error('Anthropic API key is not configured in secure vault.');
    const target = new URL('/v1/messages', parsedUrl);
    const res = await fetch(target, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': req.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: req.model,
        max_tokens: 2048,
        system: req.systemPrompt,
        messages: [{ role: 'user', content: req.diffPayload }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = data.content?.find((c) => c.type === 'text')?.text ?? '{}';
    const parsed = safeParseJsonPayload(text);
    const tokensUsed = (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0);
    return {
      summary: parsed.summary || 'Completed AI review via Anthropic.',
      findings: parsed.findings,
      tokensUsed,
      estimatedCostUsd: Number(((tokensUsed / 1_000_000) * 6).toFixed(4)),
      providerMode: 'live-api',
    };
  }

  if (req.providerId === 'ollama') {
    const target = new URL('/api/chat', parsedUrl);
    const res = await fetch(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: req.model,
        stream: false,
        format: 'json',
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.diffPayload },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Ollama API error (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { message?: { content?: string }; eval_count?: number; prompt_eval_count?: number };
    const parsed = safeParseJsonPayload(data.message?.content ?? '{}');
    return {
      summary: parsed.summary || 'Completed local review via Ollama.',
      findings: parsed.findings,
      tokensUsed: (data.prompt_eval_count ?? 0) + (data.eval_count ?? 0),
      estimatedCostUsd: 0,
      providerMode: 'local-http',
    };
  }

  // OpenAI or OpenAI-compatible (including controlled local test HTTP provider)
  const chatPath = parsedUrl.pathname.endsWith('/v1')
    ? `${parsedUrl.pathname}/chat/completions`
    : '/v1/chat/completions';
  const target = new URL(chatPath, parsedUrl);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (req.apiKey) headers.Authorization = `Bearer ${req.apiKey}`;

  const res = await fetch(target, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: req.model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.diffPayload },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI-compatible API error (${res.status}): ${await res.text()}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const parsed = safeParseJsonPayload(data.choices?.[0]?.message?.content ?? '{}');
  const tokensUsed = data.usage?.total_tokens ?? Math.ceil((req.systemPrompt.length + req.diffPayload.length) / 4);
  return {
    summary: parsed.summary || `Completed review via ${req.providerId}.`,
    findings: parsed.findings,
    tokensUsed,
    estimatedCostUsd: req.providerId === 'openai-compatible' ? 0 : Number(((tokensUsed / 1_000_000) * 3).toFixed(4)),
    providerMode: req.providerId === 'openai-compatible' ? 'local-http' : 'live-api',
  };
}

function safeParseJsonPayload(raw: string): {
  summary: string;
  findings: ProviderReviewResponse['findings'];
} {
  const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  try {
    const obj = JSON.parse(cleaned) as { summary?: string; findings?: ProviderReviewResponse['findings'] };
    return {
      summary: typeof obj.summary === 'string' ? obj.summary : '',
      findings: Array.isArray(obj.findings) ? obj.findings : [],
    };
  } catch {
    return { summary: cleaned.slice(0, 300), findings: [] };
  }
}
