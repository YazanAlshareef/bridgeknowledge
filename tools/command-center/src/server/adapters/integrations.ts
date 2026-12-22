import { readFile } from "node:fs/promises";
import path from "node:path";

export interface IntegrationInfo { name: string; kind: string; target: string; source: string }

async function json(p: string): Promise<Record<string, unknown> | null> {
  try { return JSON.parse(await readFile(p, "utf8")); } catch { return null; }
}

/** Declared MCP servers from .mcp.json. Only name, transport and host are read: env, headers and args are never surfaced. */
export async function readIntegrations(repoRoot: string): Promise<{ mcp: IntegrationInfo[]; hooks: string[]; marketplaces: string[] }> {
  const mcpJson = await json(path.join(repoRoot, ".mcp.json"));
  const servers = (mcpJson?.mcpServers ?? {}) as Record<string, { type?: string; url?: string; command?: string }>;
  const mcp = Object.entries(servers).map(([name, s]) => ({
    name, kind: s.type ?? (s.command ? "stdio" : "unknown"),
    target: s.url ? new URL(s.url).host : (s.command ?? ""), source: ".mcp.json",
  }));
  const settings = await json(path.join(repoRoot, ".claude", "settings.json"));
  const hooks = Object.keys((settings?.hooks ?? {}) as object);
  const marketplaces = Object.keys((settings?.extraKnownMarketplaces ?? {}) as object);
  return { mcp, hooks, marketplaces };
}
