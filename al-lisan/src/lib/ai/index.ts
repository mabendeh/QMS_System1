import "server-only";
import { AnthropicProvider } from "./anthropic";
import type { AIProvider } from "./provider";

/** Returns the configured provider, or null when no credentials are configured. */
export function getProvider(): AIProvider | null {
  const provider = process.env.AI_PROVIDER || "anthropic";
  if (provider === "anthropic") {
    const key = process.env.ANTHROPIC_API_KEY;
    return key ? new AnthropicProvider(key) : null;
  }
  return null;
}

export const isAIConfigured = () => getProvider() !== null;
