"use client";

import { useRef, useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useRouter } from "next/navigation";
import { api } from "@/trpc/react";
import { Streamdown } from "streamdown";
import rehypeRaw from "rehype-raw";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { ChatInput } from "@/components/chat/chat-input";
import { ScrollArea } from "@/components/ui/scroll-area";

const XIcon = () => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);

const PdfViewer = ({
  fileUrl,
  textToHighlight,
  initialPage,
}: {
  fileUrl: string;
  textToHighlight: string;
  initialPage?: number;
}) => {
  return (
    <div className="h-full overflow-auto bg-gray-50 p-4">
      <h3 className="mb-4 text-lg font-bold">PDF Viewer</h3>
      <div className="space-y-2">
        <p>
          <span className="font-semibold">Initial Page:</span>{" "}
          {initialPage ?? "N/A"}
        </p>
        <div className="mt-4 rounded-md border bg-white p-3 shadow-sm">
          <p className="font-semibold text-gray-700">Highlighting Text:</p>
          <blockquote className="my-2 border-l-4 border-blue-500 pl-4 text-gray-600 italic">
            {textToHighlight}
          </blockquote>
        </div>
      </div>
    </div>
  );
};

interface ChatComponentProps {
  chatId?: string;
}
interface CitationData {
  citedText: string;
  pageNumber?: number;
  fileUrl: string;
  sourceId: string;
}

export function ChatComponent({ chatId }: ChatComponentProps) {
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [citationData, setCitationData] = useState<CitationData | null>(null);
  const utils = api.useUtils();

  const { data: chatData } = api.chat.getById.useQuery(
    { id: chatId! },
    { enabled: !!chatId },
  );

  const { messages, status, sendMessage, setMessages } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages, id, body }) => ({
        body: {
          message: messages.at(-1)?.parts.find((part) => part.type === "text")
            ?.text,
          chatId,
          ...body,
        },
      }),
    }),
    onData: (data) => {
      if (data.type === "data-chatId") {
        const newChatId = (data.data as { chatId: string }).chatId;
        utils.chat.getById
          .prefetch({ id: newChatId })
          .then(() => {
            router.push(`/chat/${newChatId}`);
          })
          .catch((e) => {
            console.error("Error in prefetch:", e);
          });
      }
    },
    onFinish: () => {
      void utils.chat.getById.invalidate();
    },
  });

  useEffect(() => {
    if (chatData?.messages) {
      const uiMessages: UIMessage[] = chatData.messages.map((message) => ({
        id: message.id,
        role:
          message.role === "USER" ? ("user" as const) : ("assistant" as const),
        content: message.content,
        createdAt: message.createdAt,
        parts: [{ type: "text", text: message.content }],
      }));
      setMessages(uiMessages);
    }
  }, [chatData?.messages, setMessages]);

  const isLoading = status === "submitted" || status === "streaming";

  const handleCitationClick = ({
    messageId,
    citedText,
    pageNumber,
    fileId,
    sourceId,
  }: {
    messageId: string;
    citedText: string;
    pageNumber: number;
    fileId: string;
    sourceId: string;
  }) => {
    const message = chatData?.messages.find((msg) => msg.id === messageId);
    const fileSource =
      message?.messageSources[+sourceId - 1] ??
      message?.messageSources.find((file) => file.fileId === fileId);
    if (!message || !fileSource) return;

    setCitationData({
      citedText,
      pageNumber,
      fileUrl: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/files/${fileSource.file.supabasePath}`,
      sourceId,
    });
  };

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTop = scrollAreaRef.current.scrollHeight;
    }
  }, [messages]);

  const handleMessageSubmit = async (
    messageText: string,
    fileIds?: string[],
  ) => {
    if (!messageText.trim() || isLoading) return;

    await sendMessage(
      { text: messageText },
      { body: { fileIds: fileIds ?? [] } },
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <ResizablePanelGroup direction="horizontal" className="min-h-0 flex-1">
        <ResizablePanel defaultSize={citationData ? 60 : 100} minSize={40}>
          <div className="flex h-full min-h-0 flex-col">
            <ScrollArea className="min-h-0 flex-1 p-4" ref={scrollAreaRef}>
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="bg-muted mb-4 flex h-16 w-16 items-center justify-center rounded-full">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
                      <span className="text-primary-foreground text-sm font-bold">
                        S
                      </span>
                    </div>
                  </div>
                  <h2 className="mb-2 text-lg font-semibold">
                    Welcome to Sage Chat
                  </h2>
                  <p className="text-muted-foreground">
                    Start a conversation with your AI assistant
                  </p>
                </div>
              ) : (
                <div className="mx-auto max-w-4xl space-y-4">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex ${
                        message.role === "user"
                          ? "justify-end"
                          : "justify-start"
                      }`}
                    >
                      <div
                        className={`flex space-x-2 ${
                          message.role === "user"
                            ? "max-w-[80%] flex-row-reverse space-x-reverse"
                            : ""
                        }`}
                      >
                        <div
                          className={`rounded-lg px-4 py-2 ${
                            message.role === "user" ? "bg-muted" : "bg-gray-100"
                          }`}
                        >
                          <p className="whitespace-pre-wrap">
                            {message.parts
                              ?.filter((part) => part.type === "text")
                              .map((part, _index) => (
                                <Streamdown
                                  rehypePlugins={[rehypeRaw]}
                                  components={{
                                    // @ts-expect-error dynamic props
                                    citation: ({
                                      children,
                                      ...rest
                                    }: {
                                      children: React.ReactNode;
                                      "cited-text": string;
                                      "file-page-number": number;
                                      "file-id": string;
                                      "source-id": string;
                                    }) => (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <span
                                            className="cursor-pointer font-bold text-blue-600"
                                            onClick={() =>
                                              handleCitationClick({
                                                messageId: message.id,
                                                citedText: rest["cited-text"],
                                                pageNumber:
                                                  rest["file-page-number"],
                                                fileId: rest["file-id"],
                                                sourceId: rest["source-id"],
                                              })
                                            }
                                          >
                                            {children}
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          <p>{rest["cited-text"]}</p>
                                        </TooltipContent>
                                      </Tooltip>
                                    ),
                                  }}
                                  key={_index}
                                >
                                  {part.text}
                                </Streamdown>
                              ))}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>

            <ChatInput onSubmit={handleMessageSubmit} disabled={isLoading} />
          </div>
        </ResizablePanel>

        {citationData && (
          <>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={40} minSize={30}>
              <div className="flex h-full flex-col border-l">
                <div className="bg-muted/50 flex items-center justify-between border-b p-4">
                  <h2 className="text-sm font-medium">Source Document</h2>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setCitationData(null)}
                  >
                    <XIcon />
                  </Button>
                </div>
                <div className="flex-1 overflow-hidden">
                  <PdfViewer
                    textToHighlight={citationData.citedText}
                    initialPage={citationData.pageNumber}
                    fileUrl={citationData.fileUrl}
                  />
                </div>
              </div>
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
    </div>
  );
}
