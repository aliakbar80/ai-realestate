/**
 * What the voice page can do on this server, without any secret in the answer.
 * The browser writes speech down for free in Chrome and Edge; elsewhere the server needs a key.
 */
export function GET() {
  const configured = Boolean(process.env.AI_API_KEY);
  return Response.json({ stt: configured, tts: configured }, { headers: { "Cache-Control": "no-store" } });
}
