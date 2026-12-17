// 질문을 받아 규정을 근거로 답을 돌려주는 서버 API (POST /api/chat)
import OpenAI from "openai";
import { loadRegulations } from "@/lib/regulations";
import {
  ANSWER_SCHEMA,
  MAX_QUESTION_LENGTH,
  buildSystemPrompt,
  type ChatAnswer,
} from "@/lib/prompt";

const MODEL = "gpt-4o-mini";

/** 화면에 보여 줄 오류 응답을 만든다. */
function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  // 1) 질문 꺼내기와 확인
  let question = "";
  try {
    const body = await request.json();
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
  const docs = await loadRegulations();
  const system = buildSystemPrompt(docs);

  // 4) OpenAI에 묻기
  try {
    const client = new OpenAI();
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

    const answer = JSON.parse(message.content) as ChatAnswer;
    return Response.json(answer);
  } catch (error) {
    console.error("[api/chat] OpenAI 호출 실패:", error);
    if (error instanceof OpenAI.AuthenticationError) {
      return errorResponse(
        "AI 연결 설정(API 키)에 문제가 있습니다. 관리자에게 알려 주세요.",
        500,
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
