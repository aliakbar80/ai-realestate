import type { ZodType } from "zod";

/** A failure the client should show as is. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export const json = (data: unknown, init?: ResponseInit) => Response.json(data, init);

export const noContent = () => new Response(null, { status: 204 });

/** Wraps a handler so thrown `HttpError`s become honest JSON responses. */
export function endpoint<Args extends unknown[]>(handler: (...args: Args) => Promise<Response> | Response) {
  return async (...args: Args) => {
    try {
      return await handler(...args);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message, ...error.extra }, { status: error.status });
      console.error("[api]", error);
      return json({ error: "خطای سرور؛ دوباره تلاش کن." }, { status: 500 });
    }
  };
}

/** Reads and validates the body; a bad body is the client's fault, not a crash. */
export async function readBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new HttpError(400, "بدنهٔ درخواست JSON درست نیست.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, issue?.message || "دادهٔ فرستاده‌شده درست نیست.", { issues: parsed.error.issues });
  }
  return parsed.data;
}

/** Phone in Iranian mobile format, stored the way it was typed. */
export const PHONE = /^09\d{9}$/;
