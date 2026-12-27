import { endpoint } from "@/server/http";
import { exportUser } from "@/server/repos/users";
import { currentUser } from "@/server/session";

export const dynamic = "force-dynamic";

/** The whole account as one JSON file. */
export const GET = endpoint(async () => {
  const user = await currentUser();
  const data = await exportUser(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="melkara-data.json"`,
      "Cache-Control": "no-store",
    },
  });
});
