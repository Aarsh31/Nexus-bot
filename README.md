# NexusBot

A full-stack Retrieval-Augmented Generation (RAG) chatbot built with **Next.js 15**, **AI SDK v5**, **Drizzle ORM**, **Clerk**, and **Neon PostgreSQL (`pgvector`)**. Administrators can upload PDF documents to build a shared vector knowledge base, and signed-in users can ask questions and receive streaming, source-cited answers.

## Key Features

- **Streaming RAG Chat:** Real-time responses streamed via AI SDK v5 (`gpt-4.1-mini`) and rendered with Markdown support (`Streamdown` + AI Elements).
- **Grounded Source Citations:** Displays retrieved knowledge base passages and cosine similarity match scores in a collapsible Sources panel for each answer.
- **PDF Ingestion Pipeline:** Admin-only upload workflow with client- and server-side validation (`.pdf` extension, MIME type, `%PDF-` header check, 10 MB size cap), text extraction via `pdf-parse`, chunking, batched OpenAI embeddings (`text-embedding-3-small`), and batched PostgreSQL inserts.
- **Vector Similarity Search:** Stores 1536-dimension embeddings in Neon PostgreSQL with an HNSW cosine index (`pgvector`) and retrieves top-K passages above a configurable similarity threshold.
- **Authentication & Role-Based Access:** Clerk authentication protects `/chat` and `/api/chat` for signed-in users (returning `401` JSON for unauthenticated API calls), while `/upload` and its Server Action are restricted to users with `role: "admin"`.
- **Chat UX Controls:** Empty state, knowledge base search indicator, stop-generation button, New Chat reset, inline error alerts, and role-aware navigation links.

## Tech Stack

- **Frontend:** Next.js `15.5` (App Router), React `19`, TypeScript `5`, Tailwind CSS v4, shadcn/ui, AI Elements, `lucide-react`
- **Backend:** Next.js Route Handlers & Server Actions, AI SDK v5 (`ai`, `@ai-sdk/openai`, `@ai-sdk/react`), `zod`
- **Document Processing:** `pdf-parse` v2 (`PDFParse`), `@langchain/textsplitters`
- **Database & ORM:** Neon PostgreSQL (`pgvector`), `@neondatabase/serverless`, Drizzle ORM, `drizzle-kit`
- **Auth:** Clerk (`@clerk/nextjs` v6)
- **Linting & Formatting:** Biome
- **Telemetry (optional on Vercel):** `@vercel/analytics`, `@vercel/speed-insights`

## Architecture Overview

```text
PDF Upload (/upload, Admin Only)
  → Client check (type/size)
  → Server Action (src/app/upload/actions.ts): Clerk auth + admin check + PDF header/size validation
  → PDFParse.getText()
  → RecursiveCharacterTextSplitter (800 chars, 150 overlap)
  → Batched OpenAI text-embedding-3-small (1536 dims)
  → Batched insert into Neon PostgreSQL `documents` table (HNSW vector_cosine_ops)

Chat Query (/chat, Signed-in Users)
  → useChat<ChatMessage>() → POST /api/chat (Clerk auth + Zod validation)
  → streamText (gpt-4.1-mini) with `searchKnowledgeBase` tool (stopWhen: stepCountIs(3))
  → Query embedded → pgvector cosine similarity search (top 5, threshold 0.35 default)
  → Structured tool output ({ found, sources: [{ index, id, similarity, content }] })
  → Streamed response + collapsible Sources panel with match percentages
```

### Route & Access Model

| Route / Action | Access | Notes |
| --- | --- | --- |
| `/` | Public | Landing page and sign-in/sign-up modal triggers |
| `/chat` | Signed-in users | Redirects unauthenticated visitors via Clerk |
| `POST /api/chat` | Signed-in users | Returns `401` JSON if unauthenticated; validates body with Zod |
| `/upload` & `processPdfFile` | Admins only | Requires `sessionClaims.metadata.role === "admin"`; enforced in both middleware and Server Action |

## Screenshots

Chatbot UI:

![Chatbot UI](./output/chatBotUI.png)

> *Note: An updated homepage screenshot will be added after running locally with configured environment variables.*

## Prerequisites

- **Node.js** 18+ (tested with Node 24)
- **Neon PostgreSQL** database (with `pgvector` support)
- **OpenAI API key** (access to `text-embedding-3-small` and `gpt-4.1-mini`)
- **Clerk application**

## Getting Started

### 1. Clone and install dependencies

```bash
git clone https://github.com/Aarsh31/Nexus-bot.git
cd Nexus-bot
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Description |
| --- | --- |
| `NEON_DATABASE_URL` | Neon PostgreSQL connection string (`?sslmode=require`) |
| `OPENAI_API_KEY` | OpenAI API key for embeddings and chat completions |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key |
| `SIMILARITY_THRESHOLD` | *(Optional)* Cosine similarity cutoff in `[0, 1]` (default `0.35`) |

Never commit `.env.local` or any real API keys.

### 3. Configure Clerk admin role

To allow a user to access `/upload` and run `processPdfFile`:

1. In the Clerk Dashboard, open **Sessions → Customize session token** and add:
   ```json
   {
     "metadata": "{{user.public_metadata}}"
   }
   ```
2. Open the target user's profile in Clerk and set **Public metadata** to:
   ```json
   {
     "role": "admin"
   }
   ```

### 4. Set up the database (Neon + pgvector)

Run the included Drizzle migrations (`migrations/0000_*` enables `vector`, `migrations/0001_*` creates the `documents` table and HNSW index):

```bash
npx drizzle-kit migrate
```

### 5. Run the development server

```bash
npm run dev
```

Open `http://localhost:3000`. Sign in as an admin, navigate to **Upload**, and index the included sample file (`Company_Policy_Document.pdf`) to test retrieval in **Chat**.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run Biome checks (`biome check`) |
| `npm run format` | Format code with Biome |
| `npm run typecheck` | Run TypeScript type check (`tsc --noEmit`) |

## Known Limitations

- **Shared knowledge base (no per-user isolation):** All uploaded PDF chunks are stored in a single global `documents` table without `userId`, source filename, or delete UI. Signed-in users query the shared admin-curated corpus.
- **No chat persistence:** Conversation history is held in client state and resets on page reload or clicking **New Chat**.
- **Text-based PDFs only:** Scanned/image-only PDFs without embedded text return `"No extractable text found in PDF."`
- **No built-in rate limiting:** Consider adding rate limiting before exposing `/api/chat` publicly.
- **Document management not yet implemented:** Listing and deleting uploaded documents (plus filename citations) requires a schema migration (`userId`, `filename`, `createdAt`).

## Author

Built and maintained by **aarsh31** ([@Aarsh31](https://github.com/Aarsh31)) — [aarshsharma62690@gmail.com](mailto:aarshsharma62690@gmail.com)
