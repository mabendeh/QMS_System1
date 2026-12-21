import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AIProvider, ChatTurn, StreamEvent } from "./provider";

/**
 * Anthropic (Claude) implementation of AIProvider.
 * - Model: claude-opus-5-5 by default (override with AI_MODEL).
 * - Thinking is adaptive (always on for this model); effort is set explicitly.
 * - Server-side refusal fallbacks are enabled ("default" routing) so a safety-classifier
 *   decline is retried on a fallback model inside the same call.
 * - Top-level cache_control caches the stable system prompt prefix.
 */
export class AnthropicProvider implements AIProvider {
  readonly id = "anthropic";
  readonly model: string;
  private client: Anthropic;

  constructor(apiKey: string, model = process.env.AI_MODEL || "claude-opus-5-5") {
    this.client = new Anthropic({ apiKey });
    this.model = model;
  }

  async *stream({
    system,
    messages,
    maxTokens,
    signal,
  }: {
    system: string;
    messages: ChatTurn[];
    maxTokens: number;
    signal?: AbortSignal;
  }): AsyncIterable<StreamEvent> {
    const stream = this.client.beta.messages.stream(
      {
        model: this.model,
        max_tokens: maxTokens,
        system,
        messages,
        cache_control: { type: "ephemeral" },
        output_config: { effort: (process.env.AI_EFFORT as "low" | "medium" | "high") || "medium" },
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal },
    );
    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield { type: "text", text: event.delta.text };
      }
    }
    const final = await stream.finalMessage();
    yield {
      type: "done",
      model: final.model,
      inputTokens: final.usage.input_tokens + (final.usage.cache_read_input_tokens ?? 0),
      outputTokens: final.usage.output_tokens,
      stopReason: final.stop_reason,
    };
  }
}
