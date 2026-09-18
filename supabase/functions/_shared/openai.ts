/**
 * Shared helper for calling OpenAI's Chat Completions API.
 *
 * The web app's server functions call Lovable's OpenAI-compatible gateway
 * (`https://ai.gateway.lovable.dev/v1/chat/completions`) with a `Lovable-API-Key`
 * header. This native build talks to OpenAI directly instead, since the secret
 * can never ship inside the iOS bundle and must live only in the edge function.
 *
 * Request bodies are otherwise unchanged: the same system prompt, user content
 * array (text + image_url entries), `tools` + `tool_choice` for forced
 * function-calling, and `response_format: { type: "json_schema", ... }` all
 * work the same way against OpenAI's endpoint.
 */

/** Vision-capable, tool/function-calling-capable model used for every AI call. */
export const OPENAI_MODEL = "gpt-4o";

const OPENAI_ENDPOINT = "https://api.openai.com/v1/chat/completions";

/** Thrown when OpenAI answers with a non-2xx status. Carries the raw status/body so callers can decide how to react (e.g. 429 rate limiting). */
export class OpenAIError extends Error {
  status: number;
  body: string;

  constructor(status: number, body: string) {
    super(`OpenAI request failed (${status}): ${body.slice(0, 500)}`);
    this.status = status;
    this.body = body;
  }
}

export interface OpenAIChatResponse {
  choices?: {
    message?: {
      content?: string;
      tool_calls?: { function?: { arguments?: string } }[];
    };
  }[];
}

/**
 * Posts a chat-completions request to OpenAI and returns the parsed JSON
 * payload. Throws `OpenAIError` on a non-ok response, and a plain `Error` when
 * `OPENAI_API_KEY` is not configured.
 */
export async function callOpenAIChat(
  body: Record<string, unknown>,
): Promise<OpenAIChatResponse> {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) throw new Error("AI is not configured for this app yet.");

  const response = await fetch(OPENAI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: OPENAI_MODEL, ...body }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new OpenAIError(response.status, text);
  }

  return (await response.json()) as OpenAIChatResponse;
}
