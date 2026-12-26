import { randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { getDb } from "./db";
import { createUser, findUser, type UserRow } from "./repos/users";

export const SESSION_COOKIE = "melkara_sid";
const MAX_AGE = 60 * 60 * 24 * 30;

async function cookieOptions() {
  const proto = (await headers()).get("x-forwarded-proto") ?? "";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE,
    // The cookie is only marked secure where the request itself came over TLS.
    secure: proto.split(",")[0]?.trim() === "https",
  };
}

export function createSession(userId: string) {
  const token = randomBytes(24).toString("base64url");
  const now = new Date().toISOString();
  getDb().prepare("INSERT INTO sessions (token, user_id, created_at, last_seen) VALUES (?, ?, ?, ?)").run(token, userId, now, now);
  return token;
}

export function dropSession(token: string) {
  getDb().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

async function startSession(userId: string) {
  const token = createSession(userId);
  (await cookies()).set(SESSION_COOKIE, token, await cookieOptions());
  return token;
}

export async function currentUser(): Promise<UserRow> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const row = getDb()
      .prepare("SELECT user_id FROM sessions WHERE token = ?")
      .get(token) as { user_id: string } | undefined;
    const user = row ? findUser(row.user_id) : null;
    if (user) {
      getDb().prepare("UPDATE sessions SET last_seen = ? WHERE token = ?").run(new Date().toISOString(), token);
      return user;
    }
    jar.delete(SESSION_COOKIE);
  }
  // Anyone who opens the app gets a real account row, so their data has a home
  // before they sign in.
  const user = createUser(randomUUID());
  await startSession(user.id);
  return user;
}

/**
 * Points the browser at another account. A guest that signs up keeps its own id
 * instead, so this is only for a phone that already has an account. The old
 * session row goes away, but its cookie is replaced rather than deleted: two
 * writes to one cookie in a single response can land in the wrong order.
 */
export async function switchSession(targetId: string) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) dropSession(token);
  return startSession(targetId);
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) dropSession(token);
  jar.delete(SESSION_COOKIE);
}
