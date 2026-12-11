/**
 * FORGE AI gateway.
 *
 * Provider-agnostic chat-completion interface. The active provider is
 * selected by the AI_PROVIDER env var (anthropic / bedrock / azure /
 * vllm / stub). Each provider falls back to "stub" when its required
 * env vars are missing, so dev and preview work without credentials.
 *
 * Anthropic is implemented via direct fetch to api.anthropic.com so we
 * don't pull in the SDK for a single endpoint. Bedrock requires AWS
 * SigV4 signing and is left as a deliberate stub until we need it.
 *
 * BL-AI-TOOLS — structured output. A caller that wants JSON passes a
 * zod schema to `completeStructuredForTenant`. The gateway turns it into
 * a single forced tool call on providers that support tools (Anthropic,
 * Azure OpenAI, vLLM when VLLM_SUPPORTS_TOOLS=1) so the model returns a
 * typed object rather than prose we have to brace-hunt through. On other
 * providers, or when a tool call does not come back, it falls back to
 * extracting JSON from the text. Either way the payload is validated
 * against the schema and the outcome is recorded in ai_call_log.
 *
 * BL-AI-ROUTING — model routing. Unless a caller pins `model`, the
 * tenant gateway picks one per feature: fast / standard / strong classes
 * mapped to concrete models per provider, with per-tenant overrides.
 * See src/lib/ai-routing.ts.
 *
 * BL-AI-STREAMING — pass `onDelta` to receive text as it is generated.
 * Anthropic streams natively; other providers deliver the whole text in
 * one callback when they finish. The returned result is always the
 * complete aggregate, so quota, telemetry and validation are unchanged.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { z } from "zod";
import { fetchWithRetry } from "@/lib/http-retry";
import { withUntrustedContentRule } from "@/lib/prompt-safety";

/**
 * BL-AIX Phase 1a — deadlines for the provider's response to start. A
 * non-streaming answer arrives with its headers, so this bounds the whole
 * generation (inside the 300-second function limit, leaving room for the
 * caller's own work); a stream only has to start within the shorter one.
 */
const COMPLETION_DEADLINE_MS = 150_000;
const STREAM_FIRST_BYTE_DEADLINE_MS = 60_000;
import type { AiFeature } from "@/lib/ai-features";
import { promptVersionFor } from "@/lib/ai-prompt-versions";
import {
  AI_FEATURE_MODEL_CLASS,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_VLLM_MODEL,
  modelTableFor,
  resolveModelForFeature,
  routingEnabled,
} from "@/lib/ai-routing";
import {
  canServe,
  capabilitiesFor,
  clampMaxTokens,
  claudeSurface,
  isFallbackEligible,
  thinkingEffort,
  thinkingMaxTokens,
} from "@/lib/ai-capabilities";
import { createSseParser } from "@/lib/sse";
import { describeZodIssues } from "@/lib/zod-issues";
import { isTruncatedStop, truncatedAnswerMessage } from "@/lib/ai-stop";

export type AIRole = "user" | "assistant";

export type AIMessage = {
  role: AIRole;
  content: string;
  /**
   * BL-AIX Phase 1g — text at the start of this message that other calls
   * repeat word for word (a proposal's shared solicitation context).
   * Anthropic receives it as its own block with a cache marker, so a
   * repeat within five minutes reads it at a tenth of the input price.
   * Other providers receive it in front of `content`, where their own
   * prefix caching can find it. Anything that changes from call to call
   * belongs in `content`, or every call misses.
   */
  cachedPrefix?: string;
};

/** The text a model reads for one message: its cached prefix, then its content. */
export function messageText(m: AIMessage): string {
  return m.cachedPrefix ? `${m.cachedPrefix}\n\n${m.content}` : m.content;
}

/** Anthropic allows four cache breakpoints in one request. */
const MAX_CACHE_BREAKPOINTS = 4;

/**
 * A binary document attached to the user turn. Anthropic supports PDF
 * via document content blocks and images (jpeg/png/webp/gif) via image
 * content blocks. Other providers receive the user prompt without the
 * attachment and should gracefully degrade.
 */
export type AIDocumentMedia =
  | "application/pdf"
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif";

export type AIDocument = {
  /** Filesystem-style hint for the model — surfaced inside the prompt. */
  name?: string;
  mediaType: AIDocumentMedia;
  /** Raw bytes — the gateway base64-encodes per provider. */
  bytes: Uint8Array;
};

/**
 * BL-AI-TOOLS — a single tool the model is forced to call. `inputSchema`
 * is JSON Schema with an object at the root (Anthropic and OpenAI both
 * require that). Build it with `zodToToolSchema`.
 */
export type AIToolSpec = {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
};

export type AICompleteOptions = {
  system?: string;
  messages: AIMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
  /**
   * If true, the system prompt is sent with cache_control on
   * Anthropic so repeat calls with the same system text hit
   * the prompt cache.
   */
  cacheSystem?: boolean;
  /**
   * Documents attached to the FIRST user message. Anthropic-only for
   * now (PDF document blocks). Other providers receive a synthesized
   * note in place of the document.
   */
  documents?: AIDocument[];
  /**
   * BL-AI-TOOLS — when set, the provider is asked to answer by calling
   * this tool (forced). The tool input comes back in `structured`.
   * Providers without tool support ignore it and answer in text.
   */
  tool?: AIToolSpec;
  /**
   * BL-AI-STREAMING — receive text deltas as they arrive. Ignored when
   * `tool` is set (structured output is not streamed). Providers that
   * cannot stream call this once with the full text at the end, so a
   * caller can always render progressively without branching.
   */
  onDelta?: (text: string) => void;
  /**
   * BL-NAV-LIFECYCLE 5b — let the model search the web with Anthropic's
   * server-side search tool (billed per search on the Anthropic account;
   * `maxUses` bounds the searches of one call, continuations included).
   * Anthropic only: other providers refuse it, and a call that carries it
   * is never moved to a fallback provider. Not streamed.
   */
  webSearch?: { maxUses: number; allowedDomains?: string[]; blockedDomains?: string[] };
};

/** BL-NAV-LIFECYCLE 5b — what a web-searching call found: the searches run and the pages cited. */
export type AIWebSearchOutcome = {
  /** Searches the provider ran (and bills). */
  requests: number;
  citations: { url: string; title: string; citedText: string }[];
  /** `page_age` per result URL, when the search reported one. */
  pageAges: Record<string, string>;
};

export type AICompleteResult = {
  text: string;
  provider: AIProviderName;
  model: string;
  /** Every prompt token the model read, cached or not (BL-AIX Phase 1g). */
  inputTokens?: number;
  outputTokens?: number;
  /** BL-AIX Phase 1g — prompt tokens read from the provider's cache (billed at about a tenth). */
  cacheReadTokens?: number;
  /** BL-AIX Phase 1g — prompt tokens written to the cache (Anthropic bills these at 1.25x). */
  cacheWriteTokens?: number;
  /** True when the call used the StubProvider (no live AI). */
  stubbed: boolean;
  /** BL-AI-TOOLS — the tool input object when the provider answered via the forced tool. */
  structured?: unknown;
  /** Provider stop / finish reason, when reported. */
  stopReason?: string;
  /** BL-AI-STREAMING — true when `onDelta` received incremental deltas from the provider. */
  streamed?: boolean;
  /** BL-NAV-LIFECYCLE 5b — present when the call carried `webSearch`. */
  webSearch?: AIWebSearchOutcome;
};

export type AIProviderName = "anthropic" | "bedrock" | "azure" | "vllm" | "stub";

export type AIProviderStatus = {
  name: AIProviderName;
  configured: boolean;
  reason: string;
};

export interface AIProvider {
  readonly name: AIProviderName;
  complete(opts: AICompleteOptions): Promise<AICompleteResult>;
}

/** BL-AIX Phase 1f — a provider's non-OK response, with its status so the gateway can tell an outage from a bad request. */
export class ProviderHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ProviderHttpError";
  }
}

// ─────────────────────────────────────────────────────────────────────
// Anthropic request / response shaping. Exported with a __ prefix so
// tests can pin the wire format without a network call.
// ─────────────────────────────────────────────────────────────────────

export function __buildAnthropicBody(
  opts: AICompleteOptions,
  model: string,
): Record<string, unknown> {
  const docs = opts.documents ?? [];
  // BL-AIX Phase 1g — a breakpoint caches everything before it, so when
  // there are more prefixes than breakpoints the latest ones keep theirs.
  const prefixed = opts.messages.flatMap((m, i) => (m.cachedPrefix ? [i] : []));
  const breakpoints = MAX_CACHE_BREAKPOINTS - (opts.system && opts.cacheSystem ? 1 : 0);
  const marked = new Set(prefixed.slice(Math.max(0, prefixed.length - breakpoints)));
  let firstUserSeen = false;
  const messages = opts.messages.map((m, i) => {
    const blocks: unknown[] = [];
    if (m.role === "user" && !firstUserSeen && docs.length > 0) {
      firstUserSeen = true;
      blocks.push(...docs.map((d) => {
        // Anthropic uses different block types for PDF vs image.
        // PDFs go through "document"; images through "image".
        if (d.mediaType === "application/pdf") {
          return {
            type: "document",
            source: {
              type: "base64",
              media_type: d.mediaType,
              data: bytesToBase64(d.bytes),
            },
            ...(d.name ? { title: d.name } : {}),
          };
        }
        return {
          type: "image",
          source: {
            type: "base64",
            media_type: d.mediaType,
            data: bytesToBase64(d.bytes),
          },
        };
      }));
    }
    if (m.cachedPrefix) {
      blocks.push({ type: "text", text: m.cachedPrefix, ...(marked.has(i) ? { cache_control: { type: "ephemeral" } } : {}) });
    }
    if (blocks.length === 0) return { role: m.role, content: m.content };
    // An empty text block is refused; a prefix can stand alone.
    if (m.content || !m.cachedPrefix) blocks.push({ type: "text", text: m.content });
    return { role: m.role, content: blocks };
  });
  // BL-AIX Phase 1i — newer models: no forced tool choice, no temperature,
  // and thinking that needs room in max_tokens (see claudeSurface).
  const surface = claudeSurface(model);
  const requested = opts.maxTokens ?? 1024;
  const body: Record<string, unknown> = {
    model,
    max_tokens: surface.thinksByDefault ? thinkingMaxTokens(requested, capabilitiesFor("anthropic", model).maxOutputTokens) : requested,
    messages,
  };
  if (typeof opts.temperature === "number" && surface.sampling) body.temperature = opts.temperature;
  if (surface.thinksByDefault) {
    const effort = thinkingEffort({ tool: Boolean(opts.tool), maxTokens: requested });
    if (effort) body.output_config = { effort };
  }
  const toolRule =
    opts.tool && !surface.forcedToolChoice ? `Answer by calling the ${opts.tool.name} tool exactly once. Do not answer in prose.` : "";
  const systemText = [opts.system, toolRule].filter(Boolean).join("\n\n");
  if (systemText) {
    body.system = opts.cacheSystem
      ? [
          {
            type: "text",
            text: systemText,
            cache_control: { type: "ephemeral" },
          },
        ]
      : systemText;
  }
  if (opts.tool) {
    body.tools = [
      {
        name: opts.tool.name,
        description:
          opts.tool.description ?? "Return the result as structured data.",
        input_schema: opts.tool.inputSchema,
      },
    ];
    // Force exactly this tool, exactly once; a model that refuses forced
    // choice is asked for it in the system prompt and may call it at most once.
    body.tool_choice = surface.forcedToolChoice
      ? { type: "tool", name: opts.tool.name, disable_parallel_tool_use: true }
      : { type: "auto", disable_parallel_tool_use: true };
  }
  if (opts.webSearch) {
    // The API takes an allow list or a block list, never both (a 400).
    const domains = opts.webSearch.allowedDomains?.length
      ? { allowed_domains: opts.webSearch.allowedDomains }
      : opts.webSearch.blockedDomains?.length
        ? { blocked_domains: opts.webSearch.blockedDomains }
        : {};
    body.tools = [
      ...((body.tools as unknown[] | undefined) ?? []),
      { type: "web_search_20250305", name: "web_search", max_uses: Math.max(1, Math.floor(opts.webSearch.maxUses)), ...domains },
    ];
  }
  return body;
}

type AnthropicUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
};

/**
 * BL-AIX Phase 1g — Anthropic's `input_tokens` counts only the uncached
 * part of the prompt. FORGE records every prompt token as input (so a
 * tenant's token count does not depend on cache luck) and the cached
 * share alongside.
 */
function anthropicPromptUsage(u: AnthropicUsage | undefined): Pick<AICompleteResult, "inputTokens" | "cacheReadTokens" | "cacheWriteTokens"> {
  const read = u?.cache_read_input_tokens ?? 0;
  const write = u?.cache_creation_input_tokens ?? 0;
  return {
    inputTokens: typeof u?.input_tokens === "number" ? u.input_tokens + read + write : undefined,
    ...(read > 0 ? { cacheReadTokens: read } : {}),
    ...(write > 0 ? { cacheWriteTokens: write } : {}),
  };
}

type AnthropicBlock = {
  type: string;
  text?: string;
  name?: string;
  input?: unknown;
  content?: unknown;
  citations?: { type?: string; url?: string; title?: string; cited_text?: string }[];
};

type AnthropicResponse = {
  content?: AnthropicBlock[];
  usage?: AnthropicUsage & { server_tool_use?: { web_search_requests?: number } };
  model?: string;
  stop_reason?: string;
};

/**
 * BL-NAV-LIFECYCLE 5b — the searches and cited pages of one response. A
 * failed search comes back as an error object, not a list (and is not
 * billed); only the usage counter and the cited pages are trusted.
 */
export function __parseWebSearch(json: AnthropicResponse): AIWebSearchOutcome {
  const blocks = json.content ?? [];
  const citations: AIWebSearchOutcome["citations"] = [];
  const pageAges: Record<string, string> = {};
  for (const b of blocks) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content as { url?: string; page_age?: string }[]) {
        if (r.url && r.page_age) pageAges[r.url] = r.page_age;
      }
    }
    for (const c of b.citations ?? []) {
      if (c.type === "web_search_result_location" && c.url) {
        citations.push({ url: c.url, title: c.title ?? "", citedText: c.cited_text ?? "" });
      }
    }
  }
  const started = blocks.filter((b) => b.type === "server_tool_use" && b.name === "web_search").length;
  return { requests: Math.max(json.usage?.server_tool_use?.web_search_requests ?? 0, started), citations, pageAges };
}

export function __parseAnthropicResponse(
  json: AnthropicResponse,
  fallbackModel: string,
): Omit<AICompleteResult, "provider" | "stubbed"> {
  const blocks = json.content ?? [];
  const text = blocks
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n")
    .trim();
  const toolBlock = blocks.find((c) => c.type === "tool_use");
  return {
    text,
    model: json.model ?? fallbackModel,
    ...anthropicPromptUsage(json.usage),
    outputTokens: json.usage?.output_tokens,
    structured: toolBlock ? toolBlock.input : undefined,
    stopReason: json.stop_reason,
  };
}

// ─────────────────────────────────────────────────────────────────────
// BL-AI-STREAMING — Anthropic Messages streaming. Events we care about:
//   message_start        → model, usage.input_tokens
//   content_block_delta  → delta.text_delta.text (appended, forwarded)
//   message_delta        → delta.stop_reason, usage.output_tokens
//   error                → thrown
// Everything else (ping, content_block_start/stop, message_stop) is noise.
// ─────────────────────────────────────────────────────────────────────

export type AnthropicStreamState = {
  text: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  stopReason?: string;
};

type AnthropicStreamEvent = {
  type: string;
  message?: { model?: string; usage?: AnthropicUsage };
  delta?: { type?: string; text?: string; stop_reason?: string };
  usage?: { output_tokens?: number };
  error?: { type?: string; message?: string };
};

export function __newAnthropicStreamState(model: string): AnthropicStreamState {
  return { text: "", model };
}

/** Apply one parsed stream event to the state; forwards text deltas. */
export function __applyAnthropicStreamEvent(
  state: AnthropicStreamState,
  ev: AnthropicStreamEvent,
  onDelta?: (text: string) => void,
): void {
  switch (ev.type) {
    case "message_start": {
      if (ev.message?.model) state.model = ev.message.model;
      if (typeof ev.message?.usage?.input_tokens === "number") {
        Object.assign(state, anthropicPromptUsage(ev.message.usage));
      }
      return;
    }
    case "content_block_delta": {
      if (ev.delta?.type === "text_delta" && typeof ev.delta.text === "string") {
        state.text += ev.delta.text;
        onDelta?.(ev.delta.text);
      }
      return;
    }
    case "message_delta": {
      if (ev.delta?.stop_reason) state.stopReason = ev.delta.stop_reason;
      if (typeof ev.usage?.output_tokens === "number") {
        state.outputTokens = ev.usage.output_tokens;
      }
      return;
    }
    case "error": {
      throw new Error(
        `Anthropic stream error: ${ev.error?.type ?? "unknown"}: ${ev.error?.message ?? ""}`.trim(),
      );
    }
    default:
      return;
  }
}

class AnthropicProvider implements AIProvider {
  readonly name = "anthropic" as const;
  constructor(
    private apiKey: string,
    private defaultModel = DEFAULT_ANTHROPIC_MODEL,
  ) {}

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json",
      "x-api-key": this.apiKey,
      "anthropic-version": "2023-06-01",
    };
  }

  async complete(opts: AICompleteOptions): Promise<AICompleteResult> {
    const model = opts.model ?? this.defaultModel;
    const body = __buildAnthropicBody(opts, model);

    if (opts.webSearch) return this.completeWithSearch(opts, model, body);

    // Structured output is not streamed; everything else can be.
    if (opts.onDelta && !opts.tool) {
      return this.completeStreaming(opts.onDelta, model, body);
    }

    const res = await fetchWithRetry(
      "https://api.anthropic.com/v1/messages",
      { method: "POST", headers: this.headers(), body: JSON.stringify(body) },
      { label: "Anthropic", timeoutMs: COMPLETION_DEADLINE_MS },
    );
    if (!res.ok) {
      const errBody = await res.text();
      throw new ProviderHttpError(`Anthropic ${res.status}: ${errBody.slice(0, 300)}`, res.status);
    }
    const json = (await res.json()) as AnthropicResponse;
    return assertAnswered({
      ...__parseAnthropicResponse(json, model),
      provider: this.name,
      stubbed: false,
    });
  }

  /**
   * BL-NAV-LIFECYCLE 5b — a call with the search tool. The API may pause a
   * long search turn (`pause_turn`); the paused answer is sent back as it
   * came, up to three times. `max_uses` counts across the whole turn, so
   * the cap holds over the continuations. Usage, searches and citations
   * are summed over every response.
   */
  private async completeWithSearch(
    opts: AICompleteOptions,
    model: string,
    body: Record<string, unknown>,
  ): Promise<AICompleteResult> {
    const total: AIWebSearchOutcome = { requests: 0, citations: [], pageAges: {} };
    const texts: string[] = [];
    let inputTokens = 0;
    let outputTokens = 0;
    let cacheRead = 0;
    let cacheWrite = 0;
    let last: AnthropicResponse = {};
    const messages = [...(body.messages as unknown[])];
    for (let turn = 0; turn < 4; turn++) {
      const res = await fetchWithRetry(
        "https://api.anthropic.com/v1/messages",
        { method: "POST", headers: this.headers(), body: JSON.stringify({ ...body, messages }) },
        { label: "Anthropic", timeoutMs: COMPLETION_DEADLINE_MS },
      );
      if (!res.ok) {
        const errBody = await res.text();
        throw new ProviderHttpError(`Anthropic ${res.status}: ${errBody.slice(0, 300)}`, res.status);
      }
      last = (await res.json()) as AnthropicResponse;
      const parsed = __parseAnthropicResponse(last, model);
      const found = __parseWebSearch(last);
      total.requests += found.requests;
      total.citations.push(...found.citations);
      Object.assign(total.pageAges, found.pageAges);
      if (parsed.text) texts.push(parsed.text);
      inputTokens += parsed.inputTokens ?? 0;
      outputTokens += parsed.outputTokens ?? 0;
      cacheRead += parsed.cacheReadTokens ?? 0;
      cacheWrite += parsed.cacheWriteTokens ?? 0;
      if (last.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: last.content ?? [] });
    }
    return assertAnswered({
      text: texts.join("\n").trim(),
      provider: this.name,
      model: last.model ?? model,
      inputTokens,
      outputTokens,
      ...(cacheRead ? { cacheReadTokens: cacheRead } : {}),
      ...(cacheWrite ? { cacheWriteTokens: cacheWrite } : {}),
      stubbed: false,
      stopReason: last.stop_reason,
      webSearch: total,
    });
  }

  private async completeStreaming(
    onDelta: (text: string) => void,
    model: string,
    body: Record<string, unknown>,
  ): Promise<AICompleteResult> {
    const res = await fetchWithRetry(
      "https://api.anthropic.com/v1/messages",
      { method: "POST", headers: this.headers(), body: JSON.stringify({ ...body, stream: true }) },
      { label: "Anthropic", timeoutMs: STREAM_FIRST_BYTE_DEADLINE_MS },
    );
    if (!res.ok) {
      const errBody = await res.text();
      throw new ProviderHttpError(`Anthropic ${res.status}: ${errBody.slice(0, 300)}`, res.status);
    }
    if (!res.body) throw new Error("Anthropic streaming response had no body.");

    const state = __newAnthropicStreamState(model);
    const parser = createSseParser();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    const apply = (payloads: string[]) => {
      for (const p of payloads) {
        let ev: AnthropicStreamEvent;
        try {
          ev = JSON.parse(p) as AnthropicStreamEvent;
        } catch {
          continue;
        }
        __applyAnthropicStreamEvent(state, ev, onDelta);
      }
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      apply(parser.push(decoder.decode(value, { stream: true })));
    }
    apply(parser.push(decoder.decode()));
    apply(parser.flush());

    return assertAnswered({
      text: state.text.trim(),
      provider: this.name,
      model: state.model,
      inputTokens: state.inputTokens,
      outputTokens: state.outputTokens,
      ...(state.cacheReadTokens ? { cacheReadTokens: state.cacheReadTokens } : {}),
      ...(state.cacheWriteTokens ? { cacheWriteTokens: state.cacheWriteTokens } : {}),
      stubbed: false,
      stopReason: state.stopReason,
      streamed: true,
    });
  }
}

/**
 * BL-AIX Phase 1i — a newer model's safety classifier can decline a
 * request (`stop_reason: "refusal"`) with nothing to show for it. That is
 * an error the caller can see and log, not an empty answer.
 */
export function assertAnswered(result: AICompleteResult): AICompleteResult {
  if (result.stopReason === "refusal" && !result.text.trim() && result.structured === undefined) {
    throw new Error("The model declined this request (refusal).");
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────────
// OpenAI-compatible request / response shaping — shared by Azure OpenAI
// and vLLM. Same __ export convention for tests.
// ─────────────────────────────────────────────────────────────────────

export function __buildOpenAiCompatBody(
  opts: AICompleteOptions,
  includeTools: boolean,
  model?: string,
): Record<string, unknown> {
  const messages: { role: string; content: string }[] = [];
  if (opts.system) messages.push({ role: "system", content: opts.system });
  for (const m of opts.messages) messages.push({ role: m.role, content: messageText(m) });

  const body: Record<string, unknown> = {
    messages,
    max_tokens: opts.maxTokens ?? 1024,
  };
  if (model) body.model = model;
  if (typeof opts.temperature === "number") body.temperature = opts.temperature;
  if (opts.tool && includeTools) {
    body.tools = [
      {
        type: "function",
        function: {
          name: opts.tool.name,
          description:
            opts.tool.description ?? "Return the result as structured data.",
          parameters: opts.tool.inputSchema,
        },
      },
    ];
    body.tool_choice = { type: "function", function: { name: opts.tool.name } };
  }
  return body;
}

type OpenAiCompatResponse = {
  choices?: {
    message?: {
      content?: string | null;
      tool_calls?: { function?: { name?: string; arguments?: string } }[];
    };
    finish_reason?: string;
  }[];
  model?: string;
  /** `prompt_tokens` already includes the cached part (BL-AIX Phase 1g). */
  usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
};

export function __parseOpenAiCompatResponse(
  json: OpenAiCompatResponse,
  fallbackModel: string,
): Omit<AICompleteResult, "provider" | "stubbed"> {
  const choice = json.choices?.[0];
  const text = choice?.message?.content?.trim() ?? "";
  let structured: unknown = undefined;
  const args = choice?.message?.tool_calls?.[0]?.function?.arguments;
  if (typeof args === "string" && args.trim()) {
    try {
      structured = JSON.parse(args);
    } catch {
      // Malformed arguments — leave undefined so the caller's text
      // fallback gets a chance, and validation reports the failure.
    }
  }
  return {
    text,
    model: json.model ?? fallbackModel,
    inputTokens: json.usage?.prompt_tokens,
    outputTokens: json.usage?.completion_tokens,
    ...(json.usage?.prompt_tokens_details?.cached_tokens ? { cacheReadTokens: json.usage.prompt_tokens_details.cached_tokens } : {}),
    structured,
    stopReason: choice?.finish_reason,
  };
}

class AzureOpenAIProvider implements AIProvider {
  readonly name = "azure" as const;
  constructor(
    private endpoint: string,
    private apiKey: string,
    private deployment: string,
    private apiVersion: string,
  ) {}

  async complete(opts: AICompleteOptions): Promise<AICompleteResult> {
    const url = `${this.endpoint.replace(/\/$/, "")}/openai/deployments/${encodeURIComponent(
      this.deployment,
    )}/chat/completions?api-version=${encodeURIComponent(this.apiVersion)}`;

    // Azure deployments are model-pinned; the model is the deployment.
    const body = __buildOpenAiCompatBody(opts, true);

    const res = await fetchWithRetry(
      url,
      { method: "POST", headers: { "content-type": "application/json", "api-key": this.apiKey }, body: JSON.stringify(body) },
      { label: "Azure OpenAI", timeoutMs: COMPLETION_DEADLINE_MS },
    );
    if (!res.ok) {
      const errBody = await res.text();
      throw new ProviderHttpError(`Azure OpenAI ${res.status}: ${errBody.slice(0, 300)}`, res.status);
    }
    const json = (await res.json()) as OpenAiCompatResponse;
    return {
      ...__parseOpenAiCompatResponse(json, this.deployment),
      provider: this.name,
      stubbed: false,
    };
  }
}

class VLLMProvider implements AIProvider {
  readonly name = "vllm" as const;
  constructor(
    private baseUrl: string,
    private apiKey: string | null,
    private defaultModel = DEFAULT_VLLM_MODEL,
    // Tool calling on vLLM depends on the served model and the
    // --enable-auto-tool-choice flag; opt in explicitly.
    private supportsTools = false,
  ) {}

  async complete(opts: AICompleteOptions): Promise<AICompleteResult> {
    const url = `${this.baseUrl.replace(/\/$/, "")}/v1/chat/completions`;
    const model = opts.model ?? this.defaultModel;
    const body = __buildOpenAiCompatBody(opts, this.supportsTools, model);

    const headers: Record<string, string> = { "content-type": "application/json" };
    if (this.apiKey) headers["authorization"] = `Bearer ${this.apiKey}`;

    const res = await fetchWithRetry(
      url,
      { method: "POST", headers, body: JSON.stringify(body) },
      { label: "vLLM", timeoutMs: COMPLETION_DEADLINE_MS },
    );
    if (!res.ok) {
      const errBody = await res.text();
      throw new ProviderHttpError(`vLLM ${res.status}: ${errBody.slice(0, 300)}`, res.status);
    }
    const json = (await res.json()) as OpenAiCompatResponse;
    return {
      ...__parseOpenAiCompatResponse(json, model),
      provider: this.name,
      stubbed: false,
    };
  }
}

class BedrockNotWiredProvider implements AIProvider {
  readonly name = "bedrock" as const;
  async complete(): Promise<AICompleteResult> {
    throw new Error(
      "Bedrock provider is selected but not yet wired. " +
        "Bedrock needs AWS SigV4 signing — install @aws-sdk/client-bedrock-runtime " +
        "and replace the BedrockNotWiredProvider class in src/lib/ai.ts.",
    );
  }
}

class StubProvider implements AIProvider {
  readonly name = "stub" as const;
  constructor(private reason: string) {}

  async complete(opts: AICompleteOptions): Promise<AICompleteResult> {
    const lastUser =
      [...opts.messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const preview = lastUser.slice(0, 240);
    const text = [
      "ForgeAXI is currently running in stub mode (no provider configured).",
      this.reason ? `Reason: ${this.reason}` : "",
      "",
      "When a provider is configured, this is where the model's response would appear.",
      preview ? `\nLast user prompt preview:\n> ${preview}${lastUser.length > 240 ? "…" : ""}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    // Simulate a one-chunk stream so streaming callers see the same
    // callback shape they get from a live provider.
    if (opts.onDelta && !opts.tool) opts.onDelta(text);

    return {
      text,
      provider: this.name,
      model: "stub-1",
      inputTokens: 0,
      outputTokens: 0,
      stubbed: true,
      streamed: Boolean(opts.onDelta && !opts.tool),
    };
  }
}

function readEnv(name: string): string | null {
  const v = process.env[name];
  return v && v.trim() ? v : null;
}

function bytesToBase64(bytes: Uint8Array): string {
  // Buffer is the safe path on Node; chunked to avoid stack issues for big
  // PDFs (~10 MB). The Anthropic API caps documents at 32 MB anyway.
  return Buffer.from(bytes).toString("base64");
}

/**
 * Returns the configured provider plus a status report for every
 * supported provider — useful for the /intelligence settings panel.
 */
export function getAIProviderStatus(): {
  active: AIProviderStatus;
  all: AIProviderStatus[];
  /** BL-AIX Phase 1f — the provider an outage falls back to (AI_FALLBACK_PROVIDER), when it is set, configured and not the active one. */
  fallback: AIProviderStatus | null;
} {
  const requested = (readEnv("AI_PROVIDER") ?? "anthropic").toLowerCase();

  const all: AIProviderStatus[] = [
    statusFor("anthropic"),
    statusFor("bedrock"),
    statusFor("azure"),
    statusFor("vllm"),
  ];

  const requestedStatus = all.find((s) => s.name === requested);
  let active: AIProviderStatus;
  if (requested === "stub") {
    active = { name: "stub", configured: true, reason: "Stub explicitly selected" };
  } else if (requestedStatus?.configured) {
    active = requestedStatus;
  } else {
    active = {
      name: "stub",
      configured: true,
      reason: requestedStatus
        ? `Falling back: ${requestedStatus.reason}`
        : `Unknown AI_PROVIDER="${requested}", falling back to stub`,
    };
  }

  const fallbackName = (readEnv("AI_FALLBACK_PROVIDER") ?? "").toLowerCase();
  const fallbackStatus = all.find((st) => st.name === fallbackName);
  const fallback =
    fallbackStatus?.configured && fallbackStatus.name !== active.name && active.name !== "stub" && fallbackStatus.name !== "bedrock"
      ? fallbackStatus
      : null;

  return { active, all, fallback };
}

function statusFor(name: AIProviderName): AIProviderStatus {
  switch (name) {
    case "anthropic": {
      const key = readEnv("ANTHROPIC_API_KEY");
      return key
        ? { name, configured: true, reason: "ANTHROPIC_API_KEY present" }
        : { name, configured: false, reason: "ANTHROPIC_API_KEY not set" };
    }
    case "bedrock":
      return {
        name,
        configured: false,
        reason:
          "Bedrock provider needs @aws-sdk/client-bedrock-runtime + SigV4 — class is currently a deliberate stub",
      };
    case "azure": {
      const endpoint = readEnv("AZURE_OPENAI_ENDPOINT");
      const key = readEnv("AZURE_OPENAI_API_KEY");
      const deployment = readEnv("AZURE_OPENAI_DEPLOYMENT");
      const missing = [
        !endpoint && "AZURE_OPENAI_ENDPOINT",
        !key && "AZURE_OPENAI_API_KEY",
        !deployment && "AZURE_OPENAI_DEPLOYMENT",
      ].filter(Boolean) as string[];
      return missing.length
        ? { name, configured: false, reason: `Missing: ${missing.join(", ")}` }
        : { name, configured: true, reason: "All Azure OpenAI vars present" };
    }
    case "vllm": {
      const base = readEnv("VLLM_BASE_URL");
      return base
        ? { name, configured: true, reason: `VLLM_BASE_URL=${base}` }
        : { name, configured: false, reason: "VLLM_BASE_URL not set" };
    }
    case "stub":
      return { name, configured: true, reason: "Stub is always available" };
  }
}

export function getAIProvider(): AIProvider {
  const { active } = getAIProviderStatus();
  return providerFor(active);
}

function providerFor(active: AIProviderStatus): AIProvider {
  switch (active.name) {
    case "anthropic":
      return new AnthropicProvider(
        readEnv("ANTHROPIC_API_KEY")!,
        readEnv("ANTHROPIC_MODEL") ?? DEFAULT_ANTHROPIC_MODEL,
      );
    case "azure":
      return new AzureOpenAIProvider(
        readEnv("AZURE_OPENAI_ENDPOINT")!,
        readEnv("AZURE_OPENAI_API_KEY")!,
        readEnv("AZURE_OPENAI_DEPLOYMENT")!,
        readEnv("AZURE_OPENAI_API_VERSION") ?? "2024-08-01-preview",
      );
    case "vllm":
      return new VLLMProvider(
        readEnv("VLLM_BASE_URL")!,
        readEnv("VLLM_API_KEY"),
        readEnv("VLLM_MODEL") ?? DEFAULT_VLLM_MODEL,
        readEnv("VLLM_SUPPORTS_TOOLS") === "1",
      );
    case "bedrock":
      return new BedrockNotWiredProvider();
    case "stub":
    default:
      return new StubProvider(active.reason);
  }
}

/** The configured provider's default model name, for the capability table. */
function defaultModelFor(name: AIProviderName): string {
  switch (name) {
    case "anthropic":
      return readEnv("ANTHROPIC_MODEL") ?? DEFAULT_ANTHROPIC_MODEL;
    case "azure":
      return readEnv("AZURE_OPENAI_DEPLOYMENT") ?? "";
    case "vllm":
      return readEnv("VLLM_MODEL") ?? DEFAULT_VLLM_MODEL;
    default:
      return "";
  }
}

/**
 * `target: "fallback"` sends the call to the AI_FALLBACK_PROVIDER instead
 * of the active one (BL-AIX Phase 1f); only the tenant gateway asks for it.
 */
export async function complete(opts: AICompleteOptions, target: "primary" | "fallback" = "primary"): Promise<AICompleteResult> {
  if (target === "fallback") {
    const { fallback } = getAIProviderStatus();
    if (!fallback) throw new Error("No fallback AI provider is configured.");
    return providerFor(fallback).complete(opts);
  }
  return getAIProvider().complete(opts);
}

// Test seam: in production this is exactly `complete`. Tests that want
// to control the provider's return shape without setting up real API
// keys can swap this via __setCompleteImplForTest. Internal callers
// (completeForTenant) call through this indirection so the swap takes
// effect — vi.mock cannot reach in-module references to `complete`.
let _completeImpl: typeof complete = complete;
export function __setCompleteImplForTest(fn: typeof complete | null): void {
  _completeImpl = fn ?? complete;
}

// ─────────────────────────────────────────────────────────────────────
// BL-AI-TOOLS — schema helpers
// ─────────────────────────────────────────────────────────────────────

/**
 * Convert a zod schema into the JSON Schema a tool `input_schema` needs.
 * Uses zod 4's built-in exporter in "input" mode (the model produces the
 * *input* to our validator). Root must be an object — both Anthropic and
 * OpenAI reject anything else, so we fail fast at build time rather than
 * at the provider.
 */
export function zodToToolSchema(schema: z.ZodType): Record<string, unknown> {
  const json = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as Record<string, unknown>;
  delete json.$schema;
  if (json.type !== "object") {
    throw new Error(
      "zodToToolSchema: tool input schemas must be an object at the root",
    );
  }
  return json;
}

export type AIStructuredValidation<T> = {
  /** Validated payload, or null when validation failed. */
  data: T | null;
  /** Human-readable reason when `data` is null. */
  parseError: string | null;
  /** True when the payload came from the provider's tool-call path. */
  viaTool: boolean;
  /** Paths where a list or object arrived as JSON text and was decoded (see `decodeNestedJson`). */
  repaired?: string[];
  /** BL-STAB-9 — the answer stopped at the output ceiling. */
  truncated?: boolean;
};

/**
 * BL-STAB-9 — a structured answer that stopped at the output ceiling is
 * not a finished answer, even when what arrived validates (tolerant
 * fields fill the missing ones with defaults). It fails with a message
 * that says it was cut off, unless the caller takes partial answers
 * (`acceptTruncated`) and handles them itself.
 */
export function applyStopReason<T>(
  validation: AIStructuredValidation<T>,
  stopReason: string | undefined,
  opts: { acceptTruncated?: boolean; maxTokens?: number },
): AIStructuredValidation<T> {
  if (!isTruncatedStop(stopReason)) return validation;
  const cut = truncatedAnswerMessage(opts.maxTokens);
  if (!opts.acceptTruncated) return { ...validation, data: null, parseError: cut, truncated: true };
  if (validation.data !== null) return { ...validation, truncated: true };
  return { ...validation, parseError: `${cut} ${validation.parseError ?? ""}`.trim(), truncated: true };
}

function describeIssues(err: z.ZodError, input: unknown): string {
  return `AI response didn't match the expected shape (${describeZodIssues(err, input)}).`;
}

/** The subset of JSON Schema the decoder walks. */
type JsonSchemaNode = {
  type?: string | string[];
  properties?: Record<string, JsonSchemaNode>;
  items?: JsonSchemaNode;
  anyOf?: JsonSchemaNode[];
  oneOf?: JsonSchemaNode[];
};

/** Every branch of `node` (itself included) that takes a value of `kind`. */
function branchesOf(node: JsonSchemaNode | undefined, kind: string): JsonSchemaNode[] {
  if (!node) return [];
  const types = Array.isArray(node.type) ? node.type : node.type ? [node.type] : [];
  const own = types.includes(kind) ? [node] : [];
  return [...own, ...[...(node.anyOf ?? []), ...(node.oneOf ?? [])].flatMap((b) => branchesOf(b, kind))];
}

/**
 * The one branch of `node` that takes a value of `kind`. None when several
 * do (a union of objects): which one the model meant would be a guess.
 */
function onlyBranch(node: JsonSchemaNode | undefined, kind: string): JsonSchemaNode | undefined {
  const branches = branchesOf(node, kind);
  return branches.length === 1 ? branches[0] : undefined;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Models answering through a tool sometimes send a nested list or object
 * as a JSON-encoded string (`"requirements": "[{...}]"`) — the content is
 * all there, only wrapped as text. Walk the payload against the tool's
 * JSON Schema (what the model was shown) and decode such a string where
 * the schema expects a list or an object and has no string branch, so
 * free text is never touched. Where a union has several list or object
 * branches the value is left alone rather than guessed at. Every decoded
 * path is listed in `repaired`.
 */
export function decodeNestedJson(node: JsonSchemaNode | undefined, value: unknown, repaired: string[] = [], path = ""): unknown {
  if (!node) return value;
  if (typeof value === "string") {
    if (branchesOf(node, "string").length > 0) return value;
    const text = value.trim();
    const kind = text.startsWith("[") ? "array" : text.startsWith("{") ? "object" : null;
    const target = kind ? onlyBranch(node, kind) : undefined;
    if (!target) return value;
    let decoded: unknown;
    try {
      decoded = JSON.parse(text);
    } catch {
      return value;
    }
    if (kind === "array" ? !Array.isArray(decoded) : !isPlainObject(decoded)) return value;
    repaired.push(path || "(root)");
    return decodeNestedJson(target, decoded, repaired, path);
  }
  if (Array.isArray(value)) {
    const items = onlyBranch(node, "array")?.items;
    if (!items) return value;
    let changed = false;
    const out = value.map((v, i) => {
      const next = decodeNestedJson(items, v, repaired, path ? `${path}.${i}` : String(i));
      changed ||= next !== v;
      return next;
    });
    return changed ? out : value;
  }
  if (isPlainObject(value)) {
    const properties = onlyBranch(node, "object")?.properties;
    if (!properties) return value;
    let out = value;
    for (const [key, child] of Object.entries(properties)) {
      if (!(key in value)) continue;
      const next = decodeNestedJson(child, value[key], repaired, path ? `${path}.${key}` : key);
      if (next !== value[key]) {
        if (out === value) out = { ...value };
        out[key] = next;
      }
    }
    return out;
  }
  return value;
}

const jsonSchemaCache = new WeakMap<z.ZodType, JsonSchemaNode | null>();

/** The JSON Schema the model is shown for `schema`; null when it cannot be expressed. */
function jsonSchemaOf(schema: z.ZodType): JsonSchemaNode | null {
  if (jsonSchemaCache.has(schema)) return jsonSchemaCache.get(schema)!;
  let json: JsonSchemaNode | null;
  try {
    json = z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }) as JsonSchemaNode;
  } catch {
    json = null;
  }
  jsonSchemaCache.set(schema, json);
  return json;
}

function validatePayload<T>(schema: z.ZodType<T>, payload: unknown, viaTool: boolean): AIStructuredValidation<T> {
  const repaired: string[] = [];
  const input = decodeNestedJson(jsonSchemaOf(schema) ?? undefined, payload, repaired);
  const parsed = schema.safeParse(input);
  const extra = repaired.length > 0 ? { repaired } : {};
  return parsed.success
    ? { data: parsed.data, parseError: null, viaTool, ...extra }
    : { data: null, parseError: describeIssues(parsed.error, input), viaTool, ...extra };
}

/**
 * Log the paths a structured answer had decoded (`decodeNestedJson`), so
 * how often each feature and model needs it can be watched. Used by the
 * live gateway and the Batches API path alike.
 */
export async function logRepairs(
  validation: Pick<AIStructuredValidation<unknown>, "repaired"> | null,
  context: { feature: string; variant?: string; model: string },
): Promise<void> {
  if (!validation?.repaired?.length) return;
  const { log } = await import("@/lib/log");
  log.warn("[ai]", "decoded nested JSON the model sent as text", { ...context, paths: validation.repaired.slice(0, 10) });
}

/**
 * Validate a completion against a schema. Prefers the tool-call payload;
 * falls back to extracting the outermost JSON object from the text for
 * providers that answered in prose. Nested JSON sent as text is decoded
 * first (`decodeNestedJson`).
 */
export function validateStructured<T>(
  schema: z.ZodType<T>,
  result: AICompleteResult,
): AIStructuredValidation<T> {
  if (result.structured !== undefined) return validatePayload(schema, result.structured, true);

  const raw = result.text ?? "";
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  const slice = start === -1 || end < start ? raw : raw.slice(start, end + 1);
  let json: unknown;
  try {
    json = JSON.parse(slice);
  } catch {
    return {
      data: null,
      parseError: "AI response was not valid JSON.",
      viaTool: false,
    };
  }
  return validatePayload(schema, json, false);
}

export function sanitizeToolName(name: string): string {
  // Anthropic: ^[a-zA-Z0-9_-]{1,64}$. OpenAI is compatible with that.
  const cleaned = name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
  return cleaned || "result";
}

// ─────────────────────────────────────────────────────────────────────
// Tenant-gated completion
// ─────────────────────────────────────────────────────────────────────

/**
 * BL-AI-TELEMETRY — options for tenant-gated calls. `feature` is
 * required so every call site declares the product surface it serves;
 * TypeScript refuses a call that forgets. Stored in ai_call_log.
 */
export type AITenantCompleteOptions = AICompleteOptions & {
  organizationId: string;
  /** Product surface making the call (see src/lib/ai-features.ts). */
  feature: AiFeature;
  /** Optional sub-mode — draft mode, extraction path, review kind. */
  variant?: string;
  /** Prompt revision; defaults to the feature's entry in PROMPT_VERSIONS (src/lib/ai-prompt-versions.ts). */
  promptVersion?: string;
};

type TenantRun<T> = {
  result: AICompleteResult;
  validation: AIStructuredValidation<T> | null;
};

/**
 * Shared implementation behind `completeForTenant` and
 * `completeStructuredForTenant`. Runs the quota pre-check, the provider
 * call, optional schema validation, telemetry, and the usage post-record.
 * Validation happens here rather than in the caller so the parse outcome
 * lands on the same ai_call_log row as the call itself.
 */
type TenantTier = Awaited<ReturnType<typeof import("@/lib/subscription-gates").getCurrentTier>>;

/**
 * BL-AI-ROUTING — the model for this feature unless the caller pinned
 * one. Tenant overrides come from the subscription row; the provider
 * table comes from env. Undefined leaves the provider default. Shared
 * with the batch path (BL-AIX Phase 1g-2).
 */
export function tenantRoutedModel(feature: AiFeature, tier: TenantTier, pinned: string | undefined): string | undefined {
  if (pinned || !routingEnabled()) return pinned;
  const route = resolveModelForFeature({
    feature,
    provider: getAIProviderStatus().active.name,
    tenantOverrides: tier?.overrides.aiModels ?? null,
  });
  return route.model ?? undefined;
}

/**
 * Refuse before any provider call when the workspace's trial ended or it
 * is already at its monthly token cap. `refuse` writes the quota_refused
 * telemetry row; the error is then thrown. Shared with the batch path.
 */
export async function refuseIfOverCap(
  organizationId: string,
  tier: TenantTier,
  refuse: (error: string) => Promise<void>,
  who?: { feature: AiFeature; userId: string | null },
): Promise<void> {
  const { getCurrentUsage, QuotaExceededError, trialRefusal } = await import("@/lib/subscription-gates");
  // BL-AUTH-ABUSE Slice 2a — a workspace whose trial ended keeps editing
  // but its AI pauses until a plan is chosen or the trial is extended.
  const trialEnded = trialRefusal(tier);
  if (tier && trialEnded) {
    await refuse("trial ended");
    throw new QuotaExceededError("aiRequestsPerMonth", 0, 0, tier.tierName, trialEnded);
  }

  // Pre-check: refuse before calling the provider when the tenant is
  // already over their token cap. The check is best-effort — a tenant
  // can sneak one final call through if multiple workers race past the
  // threshold simultaneously; same advisory-ceiling semantics as the
  // existing request-count quota.
  if (tier && tier.effectiveQuotas.aiTokensPerMonth > 0) {
    const used = await getCurrentUsage(organizationId, "aiTokensPerMonth");
    if (used >= tier.effectiveQuotas.aiTokensPerMonth) {
      // Refusals are demand we could not serve — worth counting.
      await refuse(`aiTokensPerMonth cap ${tier.effectiveQuotas.aiTokensPerMonth} reached (${used} used)`);
      // BL-AI-COST part 3 — the admins hear of it if they have not yet this month.
      const { alertIfNearAiLimit } = await import("@/lib/ai-usage-alerts");
      await alertIfNearAiLimit(organizationId, tier);
      throw new QuotaExceededError(
        "aiTokensPerMonth",
        tier.effectiveQuotas.aiTokensPerMonth,
        used,
        tier.tierName,
      );
    }
  }

  // BL-AI-COST part 2 — the company admin's caps per person and per
  // feature, in requests this month. Counted only when one applies.
  if (tier && who) {
    const { personCapFor, featureCapFor, capRefusalMessage } = await import("@/lib/ai-control");
    const caps = tier.overrides?.aiCaps;
    // BL-STAB-3c — a free feature is never refused by a person's cap.
    const { UNCOUNTED_AI_FEATURES } = await import("@/lib/ai-features");
    const personCap = UNCOUNTED_AI_FEATURES.includes(who.feature) ? null : personCapFor(caps, who.userId);
    const featureCap = featureCapFor(caps, who.feature);
    if (personCap === null && featureCap === null) return;
    const { countMonthRequests } = await import("@/lib/ai-telemetry");
    const used = await countMonthRequests({
      organizationId,
      userId: personCap === null ? null : who.userId,
      feature: featureCap === null ? null : who.feature,
    });
    const now = new Date();
    if (personCap !== null && used.person >= personCap) {
      await refuse(`person cap ${personCap} reached (${used.person} used)`);
      throw new QuotaExceededError("aiRequestsPerMonth", personCap, used.person, tier.tierName, capRefusalMessage({ kind: "person", cap: personCap, now }));
    }
    if (featureCap !== null && used.feature >= featureCap) {
      await refuse(`feature cap ${featureCap} reached (${used.feature} used)`);
      const { aiFeatureLabel } = await import("@/lib/ai-features");
      throw new QuotaExceededError(
        "aiRequestsPerMonth",
        featureCap,
        used.feature,
        tier.tierName,
        capRefusalMessage({ kind: "feature", cap: featureCap, featureLabel: aiFeatureLabel(who.feature), now }),
      );
    }
  }
}

/**
 * BL-AI-COST — the signed-in person of the current request, or null when
 * there is none (a scheduled job, a background worker, a test). Never
 * throws: reading the session outside a request fails, and that is "none".
 */
/**
 * BL-STAB-15 — the person a background job runs for. A job started by a
 * click (or retried by the jobs cron) has no signed-in request of its
 * own, so the person caps and the telemetry row name the starter here.
 */
const aiActor = new AsyncLocalStorage<{ userId: string | null }>();

export function runAsAiUser<T>(userId: string | null, work: () => Promise<T>): Promise<T> {
  return aiActor.run({ userId }, work);
}

async function requestUserId(): Promise<string | null> {
  const forced = aiActor.getStore();
  if (forced) return forced.userId;
  try {
    const { getSessionUser } = await import("@/lib/auth-helpers");
    return (await getSessionUser())?.id ?? null;
  } catch {
    return null;
  }
}

async function runTenantCompletion<T>(
  opts: AITenantCompleteOptions,
  validate: ((result: AICompleteResult) => AIStructuredValidation<T>) | null,
): Promise<TenantRun<T>> {
  const { organizationId, feature, variant, promptVersion: requestedVersion, ...rest } = opts;
  // BL-AIX Phase 1b — every row carries the prompt revision it ran on.
  const promptVersion = requestedVersion || promptVersionFor(feature);
  // Dynamic imports keep the AI gateway free of a hard dep on the
  // subscription-gates / telemetry modules — useful for the future
  // ingest / worker contexts that may use this file without them.
  const { enforceQuota, getCurrentTier } = await import("@/lib/subscription-gates");
  const { recordAiCall } = await import("@/lib/ai-telemetry");

  const tier = await getCurrentTier(organizationId);
  rest.model = tenantRoutedModel(feature, tier, rest.model);

  // BL-AI-TELEMETRY — fields common to every outcome row.
  const telemetryBase = {
    organizationId,
    // BL-AI-COST — the person whose request this is; none for scheduled work.
    userId: await requestUserId(),
    feature,
    variant,
    promptVersion,
    requestedModel: rest.model ?? "",
    maxTokens: rest.maxTokens ?? null,
    cacheSystem: rest.cacheSystem ?? false,
    hasDocuments: (rest.documents?.length ?? 0) > 0,
  };

  await refuseIfOverCap(
    organizationId,
    tier,
    (error) => recordAiCall({ ...telemetryBase, status: "quota_refused", latencyMs: 0, error }),
    { feature, userId: telemetryBase.userId },
  );

  // BL-AIX Phase 1f — what the provider can do. A request with documents
  // never goes to a provider that would drop them, and maxTokens never
  // exceeds the model's ceiling.
  const providers = getAIProviderStatus();
  const request = { tool: Boolean(rest.tool), documents: (rest.documents?.length ?? 0) > 0 };
  const primaryCaps = capabilitiesFor(providers.active.name, rest.model ?? defaultModelFor(providers.active.name), process.env);
  if (request.documents && !primaryCaps.documents) {
    const error = `The active AI provider (${providers.active.name}) cannot read attached documents; this needs Anthropic.`;
    await recordAiCall({ ...telemetryBase, status: "error", latencyMs: 0, error });
    throw new Error(error);
  }
  // BL-AIX Phase 0d — quoted documents are data, never instructions.
  const callOpts: AICompleteOptions = { ...rest, maxTokens: clampMaxTokens(rest.maxTokens, primaryCaps), system: withUntrustedContentRule(rest.system) };
  // Once text has streamed to the user, a retry elsewhere would repeat it.
  let delivered = false;
  if (rest.onDelta) {
    const onDelta = rest.onDelta;
    callOpts.onDelta = (text) => {
      delivered = true;
      onDelta(text);
    };
  }

  // Latency is measured around the provider call only, so the number
  // compares models rather than our own DB round-trips.
  let providerStartedAt = Date.now();
  let result: AICompleteResult;
  try {
    result = await _completeImpl(callOpts);
  } catch (err) {
    // BL-AIX Phase 1f — an outage that survived the provider's own retries
    // moves the call once to the fallback provider, on its model for this
    // feature's class, when it can serve the request.
    const fallback = providers.fallback;
    const fallbackModel =
      fallback && routingEnabled() ? (modelTableFor(fallback.name)[AI_FEATURE_MODEL_CLASS[feature]] ?? undefined) : undefined;
    const fallbackCaps = fallback ? capabilitiesFor(fallback.name, fallbackModel ?? defaultModelFor(fallback.name), process.env) : null;
    const useFallback = Boolean(fallback && fallbackCaps && !delivered && !rest.webSearch && isFallbackEligible(err) && canServe(fallbackCaps, request));
    const message = err instanceof Error ? err.message : String(err);
    await recordAiCall({
      ...telemetryBase,
      status: "error",
      latencyMs: Date.now() - providerStartedAt,
      error: useFallback ? `${message} (falling back to ${fallback!.name})` : message,
    });
    if (!useFallback) throw err;

    telemetryBase.requestedModel = fallbackModel ?? "";
    const fallbackStartedAt = Date.now();
    providerStartedAt = fallbackStartedAt;
    try {
      result = await _completeImpl({ ...callOpts, model: fallbackModel, maxTokens: clampMaxTokens(rest.maxTokens, fallbackCaps!) }, "fallback");
    } catch (fallbackErr) {
      await recordAiCall({
        ...telemetryBase,
        status: "error",
        latencyMs: Date.now() - fallbackStartedAt,
        error: `fallback ${fallback!.name}: ${fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr)}`,
      });
      throw fallbackErr;
    }
  }

  // BL-AI-STREAMING — providers that cannot stream return the whole
  // text at once; deliver it through the same callback so callers never
  // have to branch on provider capability.
  if (rest.onDelta && !rest.tool && !result.streamed && result.text) {
    try {
      rest.onDelta(result.text);
    } catch {
      // A failing consumer must not fail the call.
    }
  }

  const validation = validate ? validate(result) : null;
  await logRepairs(validation, { feature, variant, model: result.model });

  await recordAiCall({
    ...telemetryBase,
    status: "ok",
    latencyMs: Date.now() - providerStartedAt,
    provider: result.provider,
    model: result.model,
    inputTokens: result.inputTokens ?? 0,
    outputTokens: result.outputTokens ?? 0,
    cacheReadTokens: result.cacheReadTokens ?? 0,
    cacheWriteTokens: result.cacheWriteTokens ?? 0,
    outputChars: result.text.length,
    stubbed: result.stubbed,
    viaTool: result.structured !== undefined,
    // Stub prose can never validate; don't count it as a parse failure.
    parseOk: validation && !result.stubbed ? validation.parseError === null : null,
    parseError: validation?.parseError ?? null,
    // BL-STAB-9 — why the provider stopped, so a cut-off answer is visible.
    stopReason: result.stopReason ?? null,
  });

  // Post-record: atomically add this call's actual token usage. The
  // helper itself throws `QuotaExceededError` if the new total exceeds
  // the cap — that's *informational* on the post-record path; the call
  // succeeded and the tenant paid, so we let the result flow through
  // but the next call into this code path will be refused at pre-check.
  const tokens =
    (result.inputTokens ?? 0) + (result.outputTokens ?? 0);
  if (tokens > 0) {
    try {
      await enforceQuota(organizationId, "aiTokensPerMonth", tokens);
    } catch (err) {
      // Counter went over after this call — log so admins notice but
      // don't fail the response; the user already paid for this call's
      // output. The next call will be refused at pre-check.
      const { log } = await import("@/lib/log");
      log.warn("[completeForTenant]", "tenant just crossed token cap", {
        organizationId,
        tokens,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // BL-AI-COST part 3 — warn the company's admins at 80% and 100% of a
  // monthly limit, once a month each. Never throws.
  const { alertIfNearAiLimit } = await import("@/lib/ai-usage-alerts");
  await alertIfNearAiLimit(organizationId, tier);

  return { result, validation };
}

/**
 * BL-PACKAGES Slice 1 — tenant-gated AI completion.
 *
 * Use this in EVERY server action or API route that runs AI on behalf
 * of a tenant. The plain `complete()` above remains for unkeyed contexts
 * (cron + future ingest pipelines that don't have an `organizationId`),
 * but the long-term goal is for those callers to migrate too so we have
 * full per-tenant cost visibility.
 *
 * Enforcement model:
 *   1. **Pre-check.** Read the tenant's current `aiTokensPerMonth`
 *      usage and the effective quota. If usage is already ≥ the
 *      cap, refuse the call with `QuotaExceededError` before any
 *      provider request fires (no wasted dollar).
 *   2. **Provider call.** Identical to `complete()` — same provider,
 *      same shape, same return.
 *   3. **Post-record.** On success, atomically add the actual
 *      `inputTokens + outputTokens` to the counter via the existing
 *      `enforceQuota` machinery. Concurrent calls compose correctly.
 *
 * Why post-record rather than pre-reserve: tokens aren't known until
 * the provider responds, and the worst overshoot is bounded by a
 * single call's max_tokens (default 1024, capped at 4-8k in practice).
 * For Bronze/Free tiers with small caps we lose at most one call of
 * over-budget tokens — well below the cost of a failed reserve
 * + reconcile dance.
 *
 * Failure modes:
 *   - No subscription row → throws (deny-by-default, same as the
 *     existing `ensureFeature` posture)
 *   - Quota = 0 (unlimited) → no counter increment; the
 *     `enforceQuota` helper already short-circuits in this case
 *   - Stub provider returns 0 tokens → no counter increment;
 *     fine, the stub doesn't cost anything
 *   - Provider call throws → counter is NOT incremented; aligns
 *     with "you don't pay for failed calls"
 */
export async function completeForTenant(
  opts: AITenantCompleteOptions,
): Promise<AICompleteResult> {
  const { result } = await runTenantCompletion<never>(opts, null);
  return result;
}

export type AIStructuredOptions<T> = AITenantCompleteOptions & {
  /** Shape the model must return. Root must be a zod object. */
  schema: z.ZodType<T>;
  /** Tool name shown to the model; defaults to `<feature>_result`. */
  toolName?: string;
  /** One line telling the model what the tool records. */
  toolDescription?: string;
  /**
   * BL-STAB-9 — keep an answer that stopped at the output ceiling when what
   * arrived validates (`truncated` is set). Only for callers that handle a
   * partial answer themselves, such as the requirement sweep that splits
   * its window; otherwise a cut-off answer fails.
   */
  acceptTruncated?: boolean;
};

export type AIStructuredResult<T> = AICompleteResult & AIStructuredValidation<T>;

/**
 * BL-AI-TOOLS — tenant-gated completion that returns a validated object.
 *
 * Same gates, telemetry and quota semantics as `completeForTenant`. The
 * schema becomes a forced tool call on tool-capable providers; otherwise
 * the text is JSON-extracted. `data` is null when validation fails —
 * callers decide whether that is retryable, a refund, or a hard error.
 * Check `stubbed` before `data`: the stub provider never validates.
 */
export async function completeStructuredForTenant<T>(
  opts: AIStructuredOptions<T>,
): Promise<AIStructuredResult<T>> {
  const { schema, toolName, toolDescription, acceptTruncated, ...rest } = opts;
  const tool: AIToolSpec = {
    name: sanitizeToolName(toolName ?? `${rest.feature}_result`),
    description:
      toolDescription ??
      "Record the result as structured data matching the schema exactly.",
    inputSchema: zodToToolSchema(schema),
  };
  const { result, validation } = await runTenantCompletion<T>(
    { ...rest, tool },
    (r) => applyStopReason(validateStructured(schema, r), r.stopReason, { acceptTruncated, maxTokens: rest.maxTokens }),
  );
  const v = validation ?? { data: null, parseError: "No validation ran.", viaTool: false };
  return { ...result, ...v };
}
