"use client";

import { useChat } from "@ai-sdk/react";
import {
  BookOpenIcon,
  Loader2Icon,
  MessageSquarePlusIcon,
  SearchIcon,
} from "lucide-react";
import { Fragment, useState } from "react";
import type { ChatMessage } from "@/app/api/chat/route";
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Loader } from "@/components/ai-elements/loader";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputToolbar,
  PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Response } from "@/components/ai-elements/response";
import {
  Sources,
  SourcesContent,
  SourcesTrigger,
} from "@/components/ai-elements/sources";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const NexusChatBot = () => {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, stop, setMessages } =
    useChat<ChatMessage>({});

  const isBusy = status === "submitted" || status === "streaming";

  const handleSubmit = (message: PromptInputMessage) => {
    const text = message.text?.trim();
    if (!text || isBusy) return;
    sendMessage({ text });
    setInput("");
  };

  const handleReset = () => {
    stop();
    setMessages([]);
    setInput("");
  };

  return (
    <div className="max-w-4xl mx-auto p-6 relative w-full h-[calc(100vh-4rem)]">
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between pb-3 mb-2 border-b">
          <div>
            <h1 className="text-lg font-semibold">NexusBot Chat</h1>
            <p className="text-xs text-muted-foreground">
              Ask questions grounded in the uploaded PDF knowledge base.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={messages.length === 0 && !isBusy}
          >
            <MessageSquarePlusIcon className="size-4 mr-1.5" />
            New Chat
          </Button>
        </div>

        <Conversation className="h-full">
          <ConversationContent>
            {messages.length === 0 ? (
              <ConversationEmptyState
                icon={<BookOpenIcon className="size-8" />}
                title="Ask anything about the knowledge base"
                description="NexusBot searches indexed PDF passages and cites the sources behind each answer."
              />
            ) : (
              messages.map((message) => (
                <div key={message.id}>
                  {message.parts.map((part, index) => {
                    switch (part.type) {
                      case "text":
                        return (
                          <Fragment key={`${message.id}-${index}`}>
                            <Message from={message.role}>
                              <MessageContent>
                                <Response>{part.text}</Response>
                              </MessageContent>
                            </Message>
                          </Fragment>
                        );
                      case "tool-searchKnowledgeBase": {
                        if (
                          part.state === "input-streaming" ||
                          part.state === "input-available"
                        ) {
                          return (
                            <div
                              key={`${message.id}-${index}`}
                              className="flex items-center gap-2 py-2 text-xs text-muted-foreground"
                            >
                              <Loader2Icon className="size-3.5 animate-spin" />
                              <span>Searching knowledge base...</span>
                            </div>
                          );
                        }

                        if (part.state === "output-error") {
                          return (
                            <div
                              key={`${message.id}-${index}`}
                              className="py-2 text-xs text-destructive"
                            >
                              Knowledge base search failed.
                            </div>
                          );
                        }

                        if (part.state === "output-available") {
                          const { sources, error: toolError } = part.output;
                          if (toolError) {
                            return (
                              <div
                                key={`${message.id}-${index}`}
                                className="py-2 text-xs text-destructive"
                              >
                                {toolError}
                              </div>
                            );
                          }
                          if (!sources || sources.length === 0) {
                            return (
                              <div
                                key={`${message.id}-${index}`}
                                className="flex items-center gap-1.5 py-2 text-xs text-muted-foreground"
                              >
                                <SearchIcon className="size-3.5" />
                                <span>
                                  No matching passages found in the knowledge
                                  base.
                                </span>
                              </div>
                            );
                          }
                          return (
                            <Sources
                              key={`${message.id}-${index}`}
                              className="mt-2 mb-1 max-w-[85%]"
                            >
                              <SourcesTrigger count={sources.length} />
                              <SourcesContent className="w-full max-w-2xl">
                                {sources.map((source) => (
                                  <div
                                    key={`${source.id}-${source.index}`}
                                    className="rounded-md border bg-muted/40 p-2.5 text-xs"
                                  >
                                    <div className="mb-1 flex items-center justify-between gap-2 font-medium text-foreground">
                                      <span>Source [{source.index}]</span>
                                      <span className="text-muted-foreground">
                                        {Math.round(source.similarity * 100)}%
                                        match
                                      </span>
                                    </div>
                                    <p className="text-muted-foreground line-clamp-4 whitespace-pre-wrap">
                                      {source.content}
                                    </p>
                                  </div>
                                ))}
                              </SourcesContent>
                            </Sources>
                          );
                        }

                        return null;
                      }
                      default:
                        return null;
                    }
                  })}
                </div>
              ))
            )}
            {status === "submitted" && <Loader />}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        {error && (
          <Alert variant="destructive" className="mt-3">
            <AlertTitle>Something went wrong</AlertTitle>
            <AlertDescription>
              {error.message ||
                "Failed to get a response from NexusBot. Please try again."}
            </AlertDescription>
          </Alert>
        )}

        <PromptInput onSubmit={handleSubmit} className="mt-4">
          <PromptInputBody>
            <PromptInputTextarea
              name="message"
              placeholder="Ask a question about your uploaded documents..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <PromptInputToolbar>
              <PromptInputTools />
              <PromptInputSubmit
                status={status}
                type={isBusy ? "button" : "submit"}
                aria-label={isBusy ? "Stop generating" : "Send message"}
                onClick={isBusy ? () => stop() : undefined}
                disabled={!isBusy && !input.trim()}
              />
            </PromptInputToolbar>
          </PromptInputBody>
        </PromptInput>
      </div>
    </div>
  );
};

export default NexusChatBot;
