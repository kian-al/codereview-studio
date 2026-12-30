import dns from 'node:dns';
import https from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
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
};

const blocked = new BlockList();
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24',
  '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4', '168.63.129.16/32',
]) {
  const [address, bits] = cidr.split('/');
  blocked.addSubnet(address, Number(bits));
}

export function validateProviderEndpoint(providerId: AIProviderId, endpointUrl: string): URL {
  const denied = new Error('Provider endpoint blocked.');
  let url: URL;
  try { url = new URL(endpointUrl); } catch { throw denied; }
  if (url.username || url.password || url.search || url.hash || url.pathname.startsWith('//')) throw denied;
  if (providerId === 'openai-compatible' || providerId === 'ollama') {
    // The migration harness only supports explicit numeric loopback fixtures.
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || Number(url.port) < 1024) throw denied;
  } else {
    if (providerId !== 'openai' && providerId !== 'anthropic') throw denied;
    if (url.protocol !== 'https:' || url.port || !CLOUD_HOST_ALLOWLIST[providerId].includes(url.hostname)) throw denied;
  }
  return url;
}

async function send(target: URL, init: {
  method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal;
}): Promise<Response> {
  const signal = init.signal ?? AbortSignal.timeout(30000);
  if (target.protocol === 'http:' && target.hostname === '127.0.0.1') {
    return fetch(target, { ...init, signal, redirect: 'error' });
  }
  if (target.protocol !== 'https:' || !['api.openai.com', 'api.anthropic.com'].includes(target.host)) {
    throw new Error('Provider endpoint blocked.');
  }
  // Resolve inside the connection itself. Never retry a rejected address or follow redirects.
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Provider request failed.'));
    const request = https.request(target, {
      method: init.method, headers: init.headers, signal, agent: false, family: 4,
      lookup(host, _options, callback) {
        dns.lookup(host, { family: 4, all: true }, (error, records) => {
          if (error || !records.length || records.some(r => !isIPv4(r.address) || blocked.check(r.address))) {
            callback(new Error('Blocked address'), '', 4);
            return;
          }
          callback(null, records[0].address, 4);
        });
      },
    }, response => {
      const status = response.statusCode ?? 0;
      if (status < 200 || status >= 300) {
        response.destroy();
        fail();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('error', fail);
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 4 * 1024 * 1024) {
          response.destroy();
          fail();
        } else chunks.push(chunk);
      });
      response.on('end', () => resolve(new Response(new Uint8Array(Buffer.concat(chunks)))));
    });
    request.on('error', fail);
    request.end(init.body);
  });
}

export async function testRealProviderConnection(params: {
  providerId: AIProviderId;
  model: string;
  endpointUrl: string;
  apiKey?: string | null;
}): Promise<ProviderConnectionResult> {
  const start = Date.now();

  let parsedUrl: URL;
  try {
    parsedUrl = validateProviderEndpoint(params.providerId, params.endpointUrl);
  } catch {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      mode: 'unconfigured',
      message: 'Provider endpoint blocked.',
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

    const res = await send(target, { method: 'GET', headers, signal: controller.signal });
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
  } catch {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      mode: params.providerId === 'ollama' || params.providerId === 'openai-compatible' ? 'local-http' : 'live',
      message: 'Provider connection failed.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function invokeProviderReview(req: ProviderReviewRequest): Promise<ProviderReviewResponse> {
  try {
    return await reviewValidated(req);
  } catch {
    throw new Error('Provider review failed.');
  }
}

async function reviewValidated(req: ProviderReviewRequest): Promise<ProviderReviewResponse> {
  const parsedUrl = validateProviderEndpoint(req.providerId, req.endpointUrl);

  if (req.providerId === 'anthropic') {
    if (!req.apiKey) throw new Error('Anthropic API key is not configured in secure vault.');
    const target = new URL('/v1/messages', parsedUrl);
    const res = await send(target, {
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
    if (!res.ok) throw new Error('Provider request failed.');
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
    const res = await send(target, {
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
    if (!res.ok) throw new Error('Provider request failed.');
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

  const res = await send(target, {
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
    if (!res.ok) throw new Error('Provider request failed.');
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
    throw new Error('Invalid provider response.');
  }
}
