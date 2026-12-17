// AI에 보낼 지시문에 규칙과 규정 문서가 제대로 들어가는지 확인하는 테스트 (npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AI_RULES,
  ANSWER_SCHEMA,
  NOT_FOUND_MESSAGE,
  buildSystemPrompt,
} from "./prompt.ts";

const sampleDocs = [
  { name: "휴가규정", content: "## 제6조 (경조사 휴가)\n결혼 본인 5일" },
  { name: "복리후생규정", content: "## 제3조 (경조금)\n결혼 본인 50만 원" },
];

test("지시문에 AI가 지킬 규칙 5개가 모두 들어간다", () => {
  const prompt = buildSystemPrompt(sampleDocs);
  assert.equal(AI_RULES.length, 5);
  AI_RULES.forEach((rule, i) => {
    assert.ok(prompt.includes(`${i + 1}. ${rule}`), `규칙 ${i + 1}이 빠짐`);
  });
});

test("지시문에 규정에 없을 때 쓸 안내 문구가 들어간다", () => {
  const prompt = buildSystemPrompt(sampleDocs);
  assert.ok(prompt.includes(NOT_FOUND_MESSAGE));
});

test("지시문에 모든 규정 문서의 이름과 본문이 들어간다", () => {
  const prompt = buildSystemPrompt(sampleDocs);
  for (const doc of sampleDocs) {
    assert.ok(prompt.includes(`<문서 이름="${doc.name}">`));
    assert.ok(prompt.includes(doc.content));
  }
});

test("같은 문서로 만들면 지시문이 늘 똑같다 (캐시가 맞도록)", () => {
  assert.equal(buildSystemPrompt(sampleDocs), buildSystemPrompt(sampleDocs));
});

test("답변 형식은 근거→답→찾았는지 순서의 세 칸만 받는다", () => {
  assert.deepEqual([...ANSWER_SCHEMA.required], ["sources", "answer", "found"]);
  assert.deepEqual(Object.keys(ANSWER_SCHEMA.properties), [
    "sources",
    "answer",
    "found",
  ]);
  assert.equal(ANSWER_SCHEMA.additionalProperties, false);
});
