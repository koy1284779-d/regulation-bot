// AI가 지킬 규칙과, AI에 보낼 지시문·답변 형식을 만드는 모듈
import type { RegulationDoc } from "./regulations";

/** 규정에서 근거를 찾지 못했을 때 AI가 그대로 쓰는 안내 문구 */
export const NOT_FOUND_MESSAGE =
  "규정에서 찾을 수 없습니다. 관리팀에 문의해 주세요.";

/** 질문 글자 수 상한 */
export const MAX_QUESTION_LENGTH = 500;

/** AI가 지킬 규칙 (PLAN.md 세부 단계 3) */
export const AI_RULES = [
  "아래 <규정> 안에 적힌 내용만 근거로 답한다. 일반 상식이나 법률 지식으로 내용을 보태지 않는다. 직원이 규정과 다른 말로 물어도 뜻이 같으면 그 조항을 근거로 삼는다(예: '내년으로 넘기다'는 '이월', '아내'는 '배우자').",
  "먼저 질문과 관련된 조항을 규정 전체에서 찾아 sources에 문서명과 조항 번호(예: 휴가규정 제6조)로 1개 이상 넣고, 그 조항으로 answer를 쓴다. 일수나 금액을 답할 때 그 휴가·지원의 사용 기한, 나눠 쓰는 방법, 신청 기한 같은 조건이 다른 조항에 있으면 그 조항도 sources에 넣고 answer에 함께 알린다.",
  `규정 전체를 살펴도 관련 조항이 정말 없을 때만 found를 false로 하고, answer에는 "${NOT_FOUND_MESSAGE}"만 쓰며 sources는 비운다.`,
  "answer는 5문장 이내의 존댓말로 쓰고, 질문에 직접 관련된 내용만 담는다. 일수·금액·기한 같은 숫자는 규정에 적힌 그대로 쓴다.",
  "남은 연차 일수, 급여, 신청 처리 상태처럼 직원 개인의 정보를 묻는 질문에는 개인 정보는 조회할 수 없다고 안내하고, 관련 규정이 있으면 그 기준만 알려 준다.",
];

/** 규칙과 규정 문서를 합쳐 AI에 보낼 시스템 지시문을 만든다. */
export function buildSystemPrompt(docs: RegulationDoc[]): string {
  const rules = AI_RULES.map((rule, i) => `${i + 1}. ${rule}`).join("\n");
  const regulations = docs
    .map((doc) => `<문서 이름="${doc.name}">\n${doc.content.trim()}\n</문서>`)
    .join("\n\n");

  return [
    "당신은 회사 직원의 휴가·복리후생 질문에 답하는 사내 규정 안내 챗봇 '규정봇'이다.",
    "",
    "<규칙>",
    rules,
    "</규칙>",
    "",
    "<규정>",
    regulations,
    "</규정>",
  ].join("\n");
}

/** AI 답변의 형식 */
export type ChatAnswer = {
  /** 규정에서 근거를 찾았는지 */
  found: boolean;
  /** 직원에게 보여 줄 답 */
  answer: string;
  /** 근거 조항 목록. 예: ["휴가규정 제6조"] */
  sources: string[];
};

/**
 * AI가 반드시 이 모양의 JSON으로 답하도록 하는 형식 정의.
 * AI는 앞 칸부터 차례로 채운다. 그래서 근거 조항(sources)을 먼저 찾게 하고,
 * '찾았는지(found)'는 맨 마지막에 정하게 해서 성급하게 "못 찾음"으로 답하지 않게 한다.
 */
export const ANSWER_SCHEMA = {
  type: "object",
  properties: {
    sources: { type: "array", items: { type: "string" } },
    answer: { type: "string" },
    found: { type: "boolean" },
  },
  required: ["sources", "answer", "found"],
  additionalProperties: false,
} as const;
