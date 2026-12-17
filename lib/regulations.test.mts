// 규정 문서를 제대로 불러오는지 확인하는 테스트 (npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { loadRegulations } from "./regulations.ts";

test("규정 문서 2개를 이름순으로 불러온다", async () => {
  const docs = await loadRegulations();
  assert.deepEqual(
    docs.map((doc) => doc.name),
    ["복리후생규정", "휴가규정"],
  );
});

test("각 문서에 조항 번호가 붙은 본문이 들어 있다", async () => {
  const docs = await loadRegulations();
  for (const doc of docs) {
    assert.ok(doc.content.includes("제1조"), `${doc.name}에 제1조가 없음`);
  }
});

test("정답표가 기대는 핵심 조항이 문서에 있다", async () => {
  const docs = await loadRegulations();
  const 휴가 = docs.find((doc) => doc.name === "휴가규정")!.content;
  const 복지 = docs.find((doc) => doc.name === "복리후생규정")!.content;

  assert.match(휴가, /## 제6조 \(경조사 휴가\)/);
  assert.match(휴가, /\| 결혼 \| 본인 \| 5일 \|/);
  assert.match(복지, /## 제3조 \(경조금\)/);
  assert.match(복지, /\| 결혼 \| 본인 \| 50만 원 \|/);
});
