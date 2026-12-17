// 질문을 받아 규정을 근거로 답을 돌려주는 서버 API (POST /api/chat)
import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";
import { loadRegulations } from "@/lib/regulations";
import {
  ANSWER_SCHEMA,
  MAX_QUESTION_LENGTH,
  buildSystemPrompt,
  type ChatAnswer,
} from "@/lib/prompt";

const MODEL = "claude-sonnet-5-5";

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

  // 2) 규정 문서와 규칙으로 지시문 만들기
  const docs = await loadRegulations();
  const system = buildSystemPrompt(docs);

  // 3) Claude에 묻기 (키는 서버의 .env에서만 읽고, 화면으로 보내지 않는다)
  try {
    const client = new Anthropic();
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      // 안전 판단으로 답이 거절되면 다른 모델로 자동으로 다시 시도한다.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // 규정 문서는 매번 같으므로 캐시해서 비용과 시간을 줄인다.
      system: [
        { type: "text", text: system, cache_control: { type: "ephemeral" } },
      ],
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: ANSWER_SCHEMA },
      },
      messages: [{ role: "user", content: question }],
    });

    if (response.stop_reason === "refusal") {
      return errorResponse(
        "이 질문에는 답할 수 없습니다. 관리팀에 문의해 주세요.",
        200,
      );
    }

    const textBlock = response.content.find((block) => block.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return errorResponse(
        "답변을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
        502,
      );
    }

    const answer = JSON.parse(textBlock.text) as ChatAnswer;
    return Response.json(answer);
  } catch (error) {
    console.error("[api/chat] Claude 호출 실패:", error);
    // 키가 없거나(CredentialsError) 키가 틀린(AuthenticationError) 경우
    if (
      error instanceof CredentialsError ||
      error instanceof Anthropic.AuthenticationError
    ) {
      return errorResponse(
        "AI 연결 설정(API 키)에 문제가 있습니다. 관리자에게 알려 주세요.",
        500,
      );
    }
    if (error instanceof Anthropic.RateLimitError) {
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
