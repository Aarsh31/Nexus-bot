import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

export const textsplitter = new RecursiveCharacterTextSplitter({
  chunkSize: 800,
  chunkOverlap: 150,
  separators: ["\n\n", "\n", ". ", " ", ""],
});

export const chunkContent = async (content: string): Promise<string[]> => {
  const chunks = await textsplitter.splitText(content.trim());
  return chunks.map((chunk) => chunk.trim()).filter(Boolean);
};
