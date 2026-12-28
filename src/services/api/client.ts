/** Every call to our own backend goes through here. */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

type Options = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown; signal?: AbortSignal; keepalive?: boolean };

export async function api<T>(path: string, options: Options = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
    // Lets a write survive the page being closed right after it.
    keepalive: options.keepalive,
    // The session cookie is ours, on the same origin.
    credentials: "same-origin",
  });
  if (response.status === 204) return undefined as T;
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("json") ? await response.json() : null;
  if (!response.ok) {
    const message = (data as { error?: string } | null)?.error ?? "ارتباط با سرور برقرار نشد.";
    throw new ApiError(response.status, message);
  }
  return data as T;
}

/** Fire-and-forget write: the screen already shows the result, the server catches up. */
export function apiQuiet(path: string, options: Options = {}) {
  void api(path, options).catch(() => {
    /* offline: the browser keeps working with what it has */
  });
}
