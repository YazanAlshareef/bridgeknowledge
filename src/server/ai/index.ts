import { serverEnv } from "@/lib/env";

import {
  GeminiProvider,
  UnavailableProvider,
  type ModelProvider,
} from "./provider";

/**
 * The provider the platform is configured for. Gemini only when a key AND a
 * model name are set; otherwise the unavailable provider, so a missing
 * credential is a stated limitation and never a silent mock.
 */
export function configuredModelProvider(): ModelProvider {
  const env = serverEnv();
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL) {
    return new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL);
  }
  return new UnavailableProvider();
}

/** True when the credentials exist. Says nothing about whether they work. */
export function modelConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_MODEL);
}

export * from "./provider";
