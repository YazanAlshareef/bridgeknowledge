const PATTERNS: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/gi,
  /\bhttps:\/\/[A-Za-z0-9]+@[A-Za-z0-9.]+\.ingest\.sentry\.io\/\d+/g,
  /\b(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g,
  /\b((?:api[_-]?key|secret|token|password)\s*[:=]\s*)["']?[^\s"',;]{6,}/gi,
];

/** Strip anything that looks like a credential before text reaches the browser. Defence in depth, not a licence to ingest secrets. */
export function redact(text: string): string {
  let out = text;
  for (const p of PATTERNS) {
    out = out.replace(p, (m, g1) => (typeof g1 === "string" && g1.length < m.length ? `${g1}[redacted]${m.endsWith("@") ? "@" : ""}` : "[redacted]"));
  }
  return out;
}
