import { and, cosineDistance, desc, gt, isNotNull, sql } from "drizzle-orm";
import { getDb } from "./db-config";
import { documents } from "./db-schema";
import { generateEmbedding } from "./embeddings";

const parsedThreshold = Number(process.env.SIMILARITY_THRESHOLD);
export const DEFAULT_SIMILARITY_THRESHOLD =
  process.env.SIMILARITY_THRESHOLD !== undefined &&
  Number.isFinite(parsedThreshold) &&
  parsedThreshold >= 0 &&
  parsedThreshold <= 1
    ? parsedThreshold
    : 0.35;

export type SearchDocumentResult = {
  id: number;
  content: string;
  similarity: number;
};

export const searchDocuments = async (
  query: string,
  limit = 5,
  threshold = DEFAULT_SIMILARITY_THRESHOLD,
): Promise<SearchDocumentResult[]> => {
  const db = getDb();
  const embedding = await generateEmbedding(query);
  const similarity = sql<number>`1 - (${cosineDistance(documents.embedding, embedding)})`;

  const similarDocuments = await db
    .select({
      id: documents.id,
      content: documents.content,
      similarity,
    })
    .from(documents)
    .where(and(isNotNull(documents.embedding), gt(similarity, threshold)))
    .orderBy(desc(similarity))
    .limit(limit);

  return similarDocuments.map((doc) => ({
    id: doc.id,
    content: doc.content,
    similarity: Number(doc.similarity),
  }));
};
