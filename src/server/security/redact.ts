/**
 * Redaction for everything an AI agent's activity log stores.
 *
 * Applied BEFORE anything is persisted (never on the way out), so a secret that
 * reaches the reporting interface is not in the database to leak later. Two
 * layers, because neither alone is enough:
 *
 *  - by KEY: a field called `password` or `apiKey` is redacted whatever its value
 *    looks like;
 *  - by VALUE: a string is scanned for secret and personal-data shapes whatever
 *    its key is called, because a token pasted into a `note` field is still a token.
 *
 * Deliberately over-eager. A needlessly masked summary costs an administrator
 * some detail; a stored access token costs a breach. Pure, bounded and
 * idempotent: redacting twice gives the same result.
 */

export const REDACTED = "[REDACTED]";

const MAX_STRING = 2000;
const MAX_DEPTH = 5;
const MAX_ITEMS = 50;

/** Normalised (lower-case, letters and digits only) key fragments that mean secret. */
const SENSITIVE_KEY_PARTS = [
  "password",
  "passwd",
  "passphrase",
  "secret",
  "token",
  "apikey",
  "accesskey",
  "authorization",
  "cookie",
  "sessionid",
  "credential",
  "privatekey",
  "bearer",
  "cardnumber",
  "creditcard",
  "accountnumber",
  "routingnumber",
  "passport",
  "nationalid",
  "idnumber",
  "taxid",
  "dateofbirth",
  "signature",
];

/**
 * Short names matched exactly: as fragments they would hit ordinary words
 * ("shipping" contains "pin", "author" contains "auth").
 */
const SENSITIVE_KEY_EXACT = new Set([
  "auth",
  "dob",
  "otp",
  "pin",
  "cvv",
  "cvc",
  "ssn",
  "iban",
  "pan",
  "card",
]);

function isSensitiveKey(key: string, value: unknown): boolean {
  const normal = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (SENSITIVE_KEY_EXACT.has(normal)) return true;
  if (!SENSITIVE_KEY_PARTS.some((part) => normal.includes(part))) return false;
  // `inputTokens: 1200` is a usage count, not a credential.
  if (typeof value === "number" && /tokens?(count)?$/.test(normal)) {
    return !/(access|auth|api|session|bearer|refresh|id)tokens?$/.test(normal);
  }
  return true;
}

function luhnValid(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}…[truncated]` : text;
}

/** Secret and personal-data shapes in free text. Order matters. */
export function redactText(input: string): string {
  let text = input;

  // Credentials inside a URL, then secrets in its query string.
  text = text.replace(/(:\/\/)[^\s/@:]+:[^\s/@]+@/g, `$1${REDACTED}@`);
  text = text.replace(
    /([?&][a-z_]*(?:token|key|secret|password|signature|sig|code|auth)[a-z_]*=)[^&\s#]+/gi,
    `$1${REDACTED}`,
  );

  text = text.replace(
    /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
    `Bearer ${REDACTED}`,
  );
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g,
    REDACTED,
  );

  // Well-known provider key shapes.
  const providerKeys = [
    /\bsk-ant-[A-Za-z0-9_-]{10,}/g,
    /\b[sr]k_(?:live|test)_[A-Za-z0-9]{10,}/g,
    /\bpk_(?:live|test)_[A-Za-z0-9]{10,}/g,
    /\bsk-[A-Za-z0-9]{20,}/g,
    /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
    /\bAKIA[0-9A-Z]{16}\b/g,
    /\bxox[baprs]-[A-Za-z0-9-]{10,}/g,
  ];
  for (const pattern of providerKeys) text = text.replace(pattern, REDACTED);

  // Payment card numbers: 13 to 19 digits that pass the Luhn check. A long
  // number that is not a card (an order id) is left alone.
  text = text.replace(/\b(?:\d[ -]?){12,18}\d\b/g, (match) => {
    const digits = match.replace(/[ -]/g, "");
    return digits.length >= 13 && digits.length <= 19 && luhnValid(digits)
      ? "[REDACTED CARD]"
      : match;
  });

  // Long opaque strings: keys, hashes, anything that is not a word or an id.
  text = text.replace(/\b[A-Za-z0-9_-]{40,}\b/g, REDACTED);

  // Personal data: an email keeps its first letter and domain; an
  // international phone number goes entirely.
  text = text.replace(
    /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    "$1***@$2",
  );
  text = text.replace(/\+\d[\d\s().-]{7,}\d/g, "[REDACTED PHONE]");

  return truncate(text, MAX_STRING);
}

/**
 * Any value, made safe to store as JSON: secrets removed, size and depth
 * bounded, nothing that JSON cannot hold (bigint, function, cycle).
 */
export function redactValue(value: unknown): unknown {
  return walk(value, 0, new WeakSet<object>());
}

function walk(value: unknown, depth: number, seen: WeakSet<object>): unknown {
  switch (typeof value) {
    case "string":
      return redactText(value);
    case "number":
      return Number.isFinite(value) ? value : String(value);
    case "boolean":
      return value;
    case "bigint":
      return value.toString();
    case "undefined":
    case "function":
    case "symbol":
      return undefined;
  }
  if (value === null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  const object = value as object;
  if (seen.has(object)) return "[circular]";
  if (depth >= MAX_DEPTH) return "[too deep]";
  seen.add(object);

  try {
    if (Array.isArray(object)) {
      const items = object
        .slice(0, MAX_ITEMS)
        .map((item) => walk(item, depth + 1, seen))
        .map((item) => (item === undefined ? null : item));
      if (object.length > MAX_ITEMS) {
        items.push(`[+${object.length - MAX_ITEMS} more]`);
      }
      return items;
    }

    const out: Record<string, unknown> = {};
    const entries = Object.entries(object as Record<string, unknown>);
    for (const [key, item] of entries.slice(0, MAX_ITEMS)) {
      if (isSensitiveKey(key, item)) {
        out[key] = REDACTED;
        continue;
      }
      const cleaned = walk(item, depth + 1, seen);
      if (cleaned !== undefined) out[key] = cleaned;
    }
    if (entries.length > MAX_ITEMS) {
      out._truncated = `[+${entries.length - MAX_ITEMS} more keys]`;
    }
    return out;
  } finally {
    seen.delete(object);
  }
}

/**
 * A one-line, human-readable summary (what a task is for, what a tool did),
 * redacted and capped. `null` for nothing worth storing.
 */
export function redactSummary(
  text: string | null | undefined,
  max = 500,
): string | null {
  if (text === null || text === undefined) return null;
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return truncate(redactText(trimmed), max);
}
