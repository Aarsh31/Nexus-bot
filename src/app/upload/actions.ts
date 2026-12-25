"use server";

import { auth } from "@clerk/nextjs/server";
import { PDFParse } from "pdf-parse";
import { chunkContent } from "@/lib/chunking";
import { getDb } from "@/lib/db-config";
import { documents } from "@/lib/db-schema";
import { generateEmbeddings } from "@/lib/embeddings";

const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const INSERT_BATCH_SIZE = 100;
const PDF_MAGIC_HEADER = "%PDF-";

export type ProcessPdfResult =
  | { success: true; message: string; chunkCount: number }
  | { success: false; error: string };

export async function processPdfFile(
  formData: FormData,
): Promise<ProcessPdfResult> {
  try {
    const { userId, sessionClaims } = await auth();
    if (!userId) {
      return {
        success: false,
        error: "You must be signed in to upload documents.",
      };
    }

    if (sessionClaims?.metadata?.role !== "admin") {
      return {
        success: false,
        error: "Only administrators can upload documents.",
      };
    }

    const entry = formData.get("pdf");
    if (!(entry instanceof File)) {
      return {
        success: false,
        error: "Please select a valid PDF file.",
      };
    }

    if (entry.size === 0) {
      return {
        success: false,
        error: "The uploaded file is empty.",
      };
    }

    if (entry.size > MAX_PDF_SIZE_BYTES) {
      return {
        success: false,
        error: "PDF file must be 10 MB or smaller.",
      };
    }

    const hasPdfExtension = entry.name.toLowerCase().endsWith(".pdf");
    const hasValidMime = entry.type === "application/pdf" || entry.type === "";
    if (!hasPdfExtension || !hasValidMime) {
      return {
        success: false,
        error: "Only PDF files are supported.",
      };
    }

    const bytes = await entry.arrayBuffer();
    const buffer = Buffer.from(bytes);

    if (buffer.subarray(0, 5).toString("ascii") !== PDF_MAGIC_HEADER) {
      return {
        success: false,
        error: "Invalid PDF file format.",
      };
    }

    if (!process.env.OPENAI_API_KEY) {
      console.error("Missing OPENAI_API_KEY environment variable.");
      return {
        success: false,
        error: "Embedding service is not configured on the server.",
      };
    }

    const parser = new PDFParse({ data: buffer });
    const data = await parser.getText();

    if (!data.text || data.text.trim().length === 0) {
      return {
        success: false,
        error: "No extractable text found in PDF.",
      };
    }

    const chunks = await chunkContent(data.text);
    if (chunks.length === 0) {
      return {
        success: false,
        error: "No searchable content could be created from this PDF.",
      };
    }

    const embeddings = await generateEmbeddings(chunks);
    const records = chunks.map((content, index) => ({
      content,
      embedding: embeddings[index],
    }));

    const db = getDb();
    for (let i = 0; i < records.length; i += INSERT_BATCH_SIZE) {
      const batch = records.slice(i, i + INSERT_BATCH_SIZE);
      await db.insert(documents).values(batch);
    }

    return {
      success: true,
      chunkCount: records.length,
      message: `Created ${records.length} searchable chunk${records.length === 1 ? "" : "s"}.`,
    };
  } catch (error) {
    console.error("PDF processing error:", error);
    return {
      success: false,
      error: "Failed to process PDF. Please try again.",
    };
  }
}
