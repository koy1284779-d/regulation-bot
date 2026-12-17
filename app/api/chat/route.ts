// 질문을 받아 규정을 근거로 답을 돌려주는 서버 API (POST /api/chat)
import OpenAI from "openai";
import { loadRegulations } from "@/lib/regulations";
import {
  ANSWER_SCHEMA,
  MAX_QUESTION_LENGTH,
  buildSystemPrompt,
  type ChatAnswer,
} from "@/lib/prompt";
import { createRateLimiter, getClientIp } from "@/lib/rateLimit";

const MODEL = "gpt-4o-mini";

/** 요청 본문 크기 상한 (질문 500자를 넉넉히 담는 크기) */
const MAX_BODY_BYTES = 8 * 1024;

// 호출 횟수 제한 (AI 요금이 무한히 늘지 않게 한다)
// - 한 사람(IP)당 1분에 10번
// - 서버 전체로 1분에 100번
const perIpLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });
const globalLimiter = createRateLimiter({ limit: 100, windowMs: 60_000 });

/** 화면에 보여 줄 오류 응답을 만든다. */
function errorResponse(message: string, status: number, headers?: HeadersInit) {
  return Response.json({ error: message }, { status, headers });
}

export async function POST(request: Request) {
  // 0) 호출 횟수 제한: 본문을 읽거나 AI를 부르기 전에 가장 먼저 확인한다.
  const ipCheck = perIpLimiter(getClientIp(request.headers));
  if (!ipCheck.allowed) {
    return errorResponse(
      `질문이 너무 많습니다. ${ipCheck.retryAfterSec}초 뒤에 다시 시도해 주세요.`,
      429,
      { "Retry-After": String(ipCheck.retryAfterSec) },
    );
  }
  const globalCheck = globalLimiter("all");
  if (!globalCheck.allowed) {
    return errorResponse(
      "지금 질문이 많아 답하기 어렵습니다. 잠시 후 다시 시도해 주세요.",
      429,
      { "Retry-After": String(globalCheck.retryAfterSec) },
    );
  }

  // 본문이 너무 크면 읽지 않고 거절한다.
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_BODY_BYTES) {
    return errorResponse("요청이 너무 큽니다.", 413);
  }

  // 1) 질문 꺼내기와 확인
  let question = "";
  try {
    // content-length를 속여 보내도 실제로 읽은 크기로 한 번 더 막는다.
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return errorResponse("요청이 너무 큽니다.", 413);
    }
    const body = JSON.parse(raw);
    question = typeof body?.question === "string" ? body.question.trim() : "";
  } catch {
    return errorResponse("요청 형식이 올바르지 않습니다.", 400);
  }
  if (!question) {
    return errorResponse("질문을 입력해 주세요.", 400);
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    return errorResponse(
      `질문은 ${MAX_QUESTION_LENGTH}자 이내로 입력해 주세요.`,
      400,
    );
  }

  // 2) 키 확인 (키는 서버의 .env에서만 읽고, 화면으로 보내지 않는다)
  if (!process.env.OPENAI_API_KEY) {
    return errorResponse(
      "AI 연결 설정(API 키)에 문제가 있습니다. 관리자에게 알려 주세요.",
      500,
    );
  }

  // 3) 규정 문서와 규칙으로 지시문 만들기
  let system = "";
  try {
    const docs = await loadRegulations();
    if (docs.length === 0) throw new Error("규정 문서가 없습니다.");
    system = buildSystemPrompt(docs);
  } catch (error) {
    console.error("[api/chat] 규정 문서 읽기 실패:", error);
    return errorResponse(
      "규정 문서를 불러오지 못했습니다. 관리팀에 알려 주세요.",
      500,
    );
  }

  // 4) OpenAI에 묻기
  try {
    // 응답이 20초 넘게 없으면 포기해서 화면이 계속 기다리지 않게 한다.
    const client = new OpenAI({ timeout: 20_000, maxRetries: 1 });
    const completion = await client.chat.completions.create({
      model: MODEL,
      // 같은 질문에는 늘 같은 답이 나오도록 무작위성을 끈다.
      temperature: 0,
      max_completion_tokens: 1000,
      // 규정 문서 부분이 매번 같으므로 같은 캐시 키로 묶어 비용과 시간을 줄인다.
      prompt_cache_key: "regulation-bot",
      // AI가 반드시 정해진 모양의 JSON으로 답하게 한다.
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "regulation_answer",
          strict: true,
          schema: ANSWER_SCHEMA,
        },
      },
      messages: [
        { role: "system", content: system },
        { role: "user", content: question },
      ],
    });

    const message = completion.choices[0]?.message;
    if (message?.refusal) {
      return errorResponse(
        "이 질문에는 답할 수 없습니다. 관리팀에 문의해 주세요.",
        200,
      );
    }
    if (!message?.content) {
      return errorResponse(
        "답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
        502,
      );
    }

    // AI 답이 정해진 모양이 아니면 화면에 깨진 내용을 보내지 않는다.
    let answer: ChatAnswer;
    try {
      answer = JSON.parse(message.content) as ChatAnswer;
    } catch {
      console.error("[api/chat] AI 답변 형식 오류:", message.content);
      return errorResponse(
        "답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
        502,
      );
    }
    return Response.json(answer);
  } catch (error) {
    console.error("[api/chat] OpenAI 호출 실패:", error);
    if (error instanceof OpenAI.AuthenticationError) {
      return errorResponse(
        "AI 연결 설정(API 키)에 문제가 있습니다. 관리자에게 알려 주세요.",
        500,
      );
    }
    if (error instanceof OpenAI.APIConnectionTimeoutError) {
      return errorResponse(
        "AI 응답이 너무 늦어 멈췄습니다. 잠시 후 다시 시도해 주세요.",
        504,
      );
    }
    if (error instanceof OpenAI.RateLimitError) {
      return errorResponse(
        "지금 질문이 많아 답하기 어렵습니다. 잠시 후 다시 시도해 주세요.",
        503,
      );
    }
    return errorResponse(
      "AI 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.",
      502,
    );
  }
}
