"use client";

// 질문을 입력하고 답을 받아 대화로 쌓아 보여 주는 채팅 화면
import { useEffect, useRef, useState, type FormEvent } from "react";

/** 누르면 바로 보내지는 예시 질문 (자주 묻는 질문) */
const EXAMPLE_QUESTIONS = [
  "결혼하면 휴가가 며칠이에요?",
  "연차는 반차로도 쓸 수 있나요?",
  "건강검진 비용은 얼마까지 지원돼요?",
];

type Message =
  | { role: "user"; text: string }
  | { role: "bot"; text: string; sources: string[]; isError?: boolean };

export default function ChatBox() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  // 입력창 아래에 잠깐 보여 줄 안내 문구 (예: 빈 질문)
  const [notice, setNotice] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  // 새 메시지가 생기면 맨 아래로 스크롤한다.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  async function send(question: string) {
    const trimmed = question.trim();
    if (loading) return;
    if (!trimmed) {
      setNotice("질문을 입력해 주세요.");
      return;
    }

    setNotice("");
    setMessages((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
        // 서버가 30초 넘게 답하지 않으면 기다리기를 멈춘다.
        signal: AbortSignal.timeout(30_000),
      });
      const data = await res.json();

      if (data.error || typeof data.answer !== "string") {
        setMessages((prev) => [
          ...prev,
          {
            role: "bot",
            text:
              data.error ??
              "답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
            sources: [],
            isError: true,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: "bot", text: data.answer, sources: data.sources ?? [] },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "bot",
          text: "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
          sources: [],
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    send(input);
  }

  return (
    <div className="flex flex-1 flex-col gap-4 min-h-0">
      {/* 대화 영역 */}
      <div className="flex-1 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900">
        {messages.length === 0 && (
          <p className="mt-10 text-center text-sm text-zinc-500">
            휴가나 복리후생에 대해 궁금한 점을 물어보세요.
          </p>
        )}

        <ul className="flex flex-col gap-3">
          {messages.map((message, i) =>
            message.role === "user" ? (
              <li key={i} className="flex justify-end">
                <p className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-blue-600 px-4 py-2 text-white">
                  {message.text}
                </p>
              </li>
            ) : (
              <li key={i} className="flex justify-start">
                <div
                  className={`max-w-[80%] rounded-2xl rounded-bl-sm px-4 py-2 ${
                    message.isError
                      ? "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
                      : "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-100"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{message.text}</p>
                  {message.sources.length > 0 && (
                    <p className="mt-2 border-t border-zinc-200 pt-2 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                      근거: {message.sources.join(", ")}
                    </p>
                  )}
                </div>
              </li>
            ),
          )}

          {loading && (
            <li className="flex justify-start">
              <p className="rounded-2xl rounded-bl-sm bg-white px-4 py-2 text-zinc-500 shadow-sm dark:bg-zinc-800">
                규정을 찾아보는 중…
              </p>
            </li>
          )}
        </ul>
        <div ref={bottomRef} />
      </div>

      {/* 예시 질문 버튼: 누르면 그 질문을 바로 보낸다 */}
      <div className="flex flex-wrap gap-2">
        {EXAMPLE_QUESTIONS.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => send(question)}
            disabled={loading}
            className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-sm text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300 dark:hover:bg-blue-900"
          >
            {question}
          </button>
        ))}
      </div>

      {/* 입력창과 보내기 버튼 */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setNotice("");
          }}
          placeholder="예: 결혼하면 휴가가 며칠이에요?"
          maxLength={500}
          disabled={loading}
          className="flex-1 rounded-xl border border-zinc-300 bg-white px-4 py-3 outline-none focus:border-blue-500 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          보내기
        </button>
      </form>
      {notice && (
        <p role="alert" className="-mt-2 text-sm text-red-600 dark:text-red-400">
          {notice}
        </p>
      )}
    </div>
  );
}
