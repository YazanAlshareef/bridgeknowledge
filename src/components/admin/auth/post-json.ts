/**
 * POST JSON and read the API's reply, without throwing on a refusal. The
 * administrator sign-in screens use it for every step. `reason` is the stable
 * machine word (`challenge_expired`, `code_invalid`, `admin_2fa_not_configured`)
 * the pages translate; `code` is the API's error code.
 */
export type PostResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; reason: string | null; network: boolean };

export async function postJson<T>(
  path: string,
  body: unknown,
): Promise<PostResult<T>> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (response.ok) return { ok: true, data: payload?.data as T };
    return {
      ok: false,
      code: String(payload?.error?.code ?? "internal"),
      reason: payload?.error?.details?.reason ?? null,
      network: false,
    };
  } catch {
    return { ok: false, code: "network", reason: null, network: true };
  }
}
