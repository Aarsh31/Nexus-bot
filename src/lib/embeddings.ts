import { openai } from "@ai-sdk/openai";
import { embed, embedMany } from "ai";

const EMBEDDING_MODEL = "text-embedding-3-small";
const EMBEDDING_BATCH_SIZE = 100;

export function normalizeEmbeddingInput(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const input = normalizeEmbeddingInput(text);
  if (!input) {
    throw new Error("Cannot generate embedding for empty text");
  }

  const { embedding } = await embed({
    model: openai.textEmbeddingModel(EMBEDDING_MODEL),
    value: input,
  });

  return embedding;
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const inputs = texts.map(normalizeEmbeddingInput);
  if (inputs.some((input) => !input)) {
    throw new Error("Cannot generate embeddings containing empty text");
  }

  const allEmbeddings: number[][] = [];
  for (let i = 0; i < inputs.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = inputs.slice(i, i + EMBEDDING_BATCH_SIZE);
    const { embeddings } = await embedMany({
      model: openai.textEmbeddingModel(EMBEDDING_MODEL),
      values: batch,
    });
    allEmbeddings.push(...embeddings);
  }

  return allEmbeddings;
}
