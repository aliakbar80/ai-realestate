import { z } from "zod";
import { HttpError, PHONE, endpoint, json, readBody } from "@/server/http";
import { issueCode } from "@/server/repos/auth";
import { effectiveEnv } from "@/server/env-config";

export const dynamic = "force-dynamic";

const body = z.object({ phone: z.string().trim().regex(PHONE, "شماره موبایل معتبر وارد کن") });

/**
 * No SMS gateway is connected, so the code comes back in the response and the
 * login screen shows it. With a gateway (`OTP_DEMO=off`) that stops, honestly.
 */
export const POST = endpoint(async (request: Request) => {
  const { phone } = await readBody(request, body);
  if ((await effectiveEnv("OTP_DEMO")) === "off") {
    throw new HttpError(501, "درگاه پیامک وصل نیست؛ برای ورود آزمایشی OTP_DEMO را روشن بگذار.");
  }
  const { code, expiresAt } = await issueCode(phone);
  return json({ sent: true, channel: "demo", demoCode: code, expiresAt });
});
