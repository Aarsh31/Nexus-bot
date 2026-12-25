import { openai } from "@ai-sdk/openai";
import { auth } from "@clerk/nextjs/server";
import {
  convertToModelMessages,
  type InferUITools,
  stepCountIs,
  streamText,
  tool,
  type UIDataTypes,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { searchDocuments } from "@/lib/search";

const chatRequestSchema = z.object({
  messages: z
    .array(
      z
        .object({
          id: z.string().min(1),
          role: z.enum(["user", "assistant", "system"]),
          parts: z.array(z.object({ type: z.string() }).passthrough()),
        })
        .passthrough(),
    )
    .min(1)
    .max(100),
});

const tools = {
  searchKnowledgeBase: tool({
    description: "Search the knowledge base for relevant information",
    inputSchema: z.object({
      query: z
        .string()
        .min(1)
        .describe("The search query to find relevant documents"),
    }),
    execute: async ({ query }) => {
      try {
        const results = await searchDocuments(query, 5);
        if (results.length === 0) {
          return {
            found: false,
            sources: [] as {
              index: number;
              id: number;
              similarity: number;
              content: string;
            }[],
          };
        }
        return {
          found: true,
          sources: results.map((result, index) => ({
            index: index + 1,
            id: result.id,
            similarity: Number(result.similarity.toFixed(4)),
            content: result.content,
          })),
        };
      } catch (error) {
        console.error("Knowledge base search error:", error);
        return {
          found: false,
          sources: [] as {
            index: number;
            id: number;
            similarity: number;
            content: string;
          }[],
          error: "Error searching the knowledge base",
        };
      }
    },
  }),
};

export type ChatTools = InferUITools<typeof tools>;
export type ChatMessage = UIMessage<never, UIDataTypes, ChatTools>;

export async function POST(request: Request) {
  try {
    const { userId } = await auth();
    if (!userId) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const parsed = chatRequestSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Invalid chat request payload" },
        { status: 400 },
      );
    }

    const messages = parsed.data.messages as unknown as ChatMessage[];

    const streamingResponse = streamText({
      model: openai("gpt-4.1-mini"),
      messages: convertToModelMessages(messages),
      tools,
      system: `You are NexusBot, a helpful assistant with access to a document knowledge base.
When users ask questions that might relate to uploaded documents, always call searchKnowledgeBase before answering.
Ground your answers strictly in the retrieved sources. Cite source numbers inline like [1] or [2] when referencing retrieved passages.
If searchKnowledgeBase returns no relevant sources or does not contain the answer, clearly state that you could not find that information in the uploaded knowledge base instead of guessing.
Give concise, accurate answers directly addressing the user's question without dumping entire retrieved passages.`,
      stopWhen: stepCountIs(3),
    });

    return streamingResponse.toUIMessageStreamResponse();
  } catch (error) {
    console.error("Error in streaming chat completion:", error);
    return Response.json(
      { error: "Failed to stream completion" },
      { status: 500 },
    );
  }
}
