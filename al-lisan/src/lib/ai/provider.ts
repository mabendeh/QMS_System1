/**
 * Model abstraction layer. The rest of the app talks to `AIProvider` only, so the
 * underlying model vendor can be swapped (add a new implementation + register it in
 * getProvider) without touching routes or UI.
 */
export type ChatTurn = { role: "user" | "assistant"; content: string };

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "done"; model: string; inputTokens: number; outputTokens: number; stopReason: string | null };

export interface AIProvider {
  readonly id: string;
  readonly model: string;
  stream(params: {
    system: string;
    messages: ChatTurn[];
    maxTokens: number;
    signal?: AbortSignal;
  }): AsyncIterable<StreamEvent>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(what: string) {
    super(`AI provider not configured: ${what}`);
  }
}
