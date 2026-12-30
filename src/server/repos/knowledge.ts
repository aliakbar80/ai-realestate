/**
 * The knowledge base: plain text documents an admin can disable or delete.
 * Retrieval is deliberately keyword scoring, NOT embeddings — there is no
 * embedding provider configured in this deployment and pgvector availability is
 * unproven, so no similarity math is claimed anywhere. The AI receives the top
 * matches as reference excerpts labelled "دانش مرجع (کلیدواژه‌ای)".
 */
import { randomUUID } from "node:crypto";
import { all, one, run } from "../db";

export interface KnowledgeDocRow {
  id: string;
  title: string;
  content: string;
  tags: string[];
  status: "published" | "draft" | "disabled";
  created_at: string;
  updated_at: string;
}

const rowToDoc = (row: { id: string; title: string; content: string; tags: string; status: KnowledgeDocRow["status"]; created_at: string; updated_at: string }): KnowledgeDocRow => ({
  ...row,
  tags: JSON.parse(row.tags) as string[],
});

export const listKnowledge = () =>
  all<{ id: string; title: string; content: string; tags: string; status: KnowledgeDocRow["status"]; created_at: string; updated_at: string }>(
    "SELECT * FROM knowledge_docs ORDER BY updated_at DESC",
    [],
  ).then((rows) => rows.map(rowToDoc));

export async function createKnowledge(input: { title: string; content: string; tags?: string[]; status?: KnowledgeDocRow["status"] }) {
  const id = `kd_${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  await run("INSERT INTO knowledge_docs (id, title, content, tags, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    id,
    input.title.trim(),
    input.content.trim(),
    JSON.stringify(input.tags ?? []),
    input.status ?? "published",
    now,
    now,
  ]);
  const row = await one<{ id: string; title: string; content: string; tags: string; status: KnowledgeDocRow["status"]; created_at: string; updated_at: string }>(
    "SELECT * FROM knowledge_docs WHERE id = ?",
    [id],
  );
  return rowToDoc(row!);
}

export async function setKnowledgeStatus(id: string, status: KnowledgeDocRow["status"]) {
  await run("UPDATE knowledge_docs SET status = ?, updated_at = ? WHERE id = ?", [status, new Date().toISOString(), id]);
  const row = await one<{ id: string; title: string; content: string; tags: string; status: KnowledgeDocRow["status"]; created_at: string; updated_at: string }>(
    "SELECT * FROM knowledge_docs WHERE id = ?",
    [id],
  );
  return row ? rowToDoc(row) : null;
}

export async function deleteKnowledge(id: string) {
  await run("DELETE FROM knowledge_docs WHERE id = ?", [id]);
  return { ok: true as const };
}

/** Keyword scoring: fraction of query tokens present in the document, weighted by rarity of the token. */
export function scoreDocument(query: string, doc: { title: string; content: string; tags: string[] }): number {
  const tokens = query.toLowerCase().match(/[\u0600-\u06FF\p{L}\p{N}]{2,}/gu) ?? [];
  if (!tokens.length) return 0;
  const haystack = `${doc.title} ${doc.content} ${doc.tags.join(" ")}`.toLowerCase();
  let score = 0;
  const seen = new Set<string>();
  for (const token of tokens) {
    if (seen.has(token)) continue;
    seen.add(token);
    if (haystack.includes(token)) score += token.length >= 4 ? 2 : 1;
  }
  return score / tokens.length;
}

/** Top-k published docs by keyword overlap; empty when nothing overlaps. */
export async function searchKnowledge(query: string, topK = 3, minScore = 0.34): Promise<KnowledgeDocRow[]> {
  const docs = (await listKnowledge()).filter((doc) => doc.status === "published");
  return docs
    .map((doc) => ({ doc, score: scoreDocument(query, doc) }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((entry) => entry.doc);
}
