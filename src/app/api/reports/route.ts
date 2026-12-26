import { HttpError, endpoint, json, readBody } from "@/server/http";
import { addReport } from "@/server/repos/library";
import { getLibrary, getUsage } from "@/server/repos/users";
import { reportSchema } from "@/server/schemas";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

export const GET = endpoint(async () => {
  const user = await currentUser();
  return json({ reports: getLibrary(user.id).reports, credits: getUsage(user.id).credits });
});

/** A report costs credits; the server is the one that decides. */
export const POST = endpoint(async (request: Request) => {
  const user = await currentUser();
  const report = await readBody(request, reportSchema);
  const result = addReport(user.id, report);
  if (!result) throw new HttpError(409, "اعتبار کافی برای ساخت گزارش نیست.", { credits: getUsage(user.id).credits });
  return json({ report: result.report, credits: result.credits }, { status: 201 });
});
