import { endpoint, json } from "@/server/http";
import { requireAdmin } from "@/server/admin-guard";
import { chatLogSummary, listAdminAudit, listChatLogs } from "@/server/repos/audit";

export const dynamic = "force-dynamic";

/** Recent chat-call outcomes + the admin audit trail. Never contains user text. */
export const GET = endpoint(async (request: Request) => {
  await requireAdmin(request);
  const [logs, audit, summary] = await Promise.all([listChatLogs(50), listAdminAudit(50), chatLogSummary()]);
  return json({ logs, audit, summary });
});
