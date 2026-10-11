/**
 * POST JSON to the admin API and say what happened. Never throws: a network
 * failure and an error status both come back as `ok: false`, so a caller has one
 * path to show "that did not work and nothing changed".
 */
export async function postJson<T = unknown>(
  url: string,
  body?: unknown,
): Promise<
  { ok: true; status: number; data: T } | { ok: false; status: number }
> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) return { ok: false, status: response.status };
    const parsed = (await response.json()) as { data: T };
    return { ok: true, status: response.status, data: parsed.data };
  } catch {
    return { ok: false, status: 0 };
  }
}
