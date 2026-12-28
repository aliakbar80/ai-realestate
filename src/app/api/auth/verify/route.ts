import { z } from "zod";
import { HttpError, PHONE, endpoint, json, readBody } from "@/server/http";
import { verifyCode } from "@/server/repos/auth";
import { attachPhone, findUserByPhone } from "@/server/repos/users";
import { currentUser, switchSession } from "@/server/session";

export const dynamic = "force-dynamic";

const body = z.object({ phone: z.string().trim().regex(PHONE, "شماره موبایل معتبر وارد کن"), code: z.string().trim().min(1) });

const MESSAGES = {
  missing: "اول کد را دریافت کن.",
  expired: "کد منقضی شده؛ کد تازه بگیر.",
  invalid: "کد واردشده درست نیست.",
  locked: "تلاش‌های زیاد؛ کد تازه بگیر.",
} as const;

export const POST = endpoint(async (request: Request) => {
  const { phone, code } = await readBody(request, body);
  const result = await verifyCode(phone, code);
  if (!result.ok) throw new HttpError(result.reason === "locked" ? 429 : 400, MESSAGES[result.reason]);

  const user = await currentUser();
  const owner = await findUserByPhone(phone);
  if (owner && owner.id !== user.id) {
    // The phone already has an account: that account signs in, with its own data.
    await switchSession(owner.id);
    return json({ user: { name: owner.name, phone: owner.phone, signedIn: true } });
  }
  const upgraded = user.kind === "guest" ? await attachPhone(user.id, phone, "کاربر vahidi ai") : user;
  return json({ user: { name: upgraded.name, phone: upgraded.phone, signedIn: true } });
});
