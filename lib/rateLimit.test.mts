// 호출 횟수 제한이 제대로 막고 풀리는지 확인하는 테스트 (npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter, getClientIp } from "./rateLimit.ts";

test("정해진 횟수까지는 받고, 그다음부터 막는다", () => {
  const check = createRateLimiter({ limit: 3, windowMs: 60_000 });
  const now = 1_000_000;
  assert.equal(check("a", now).allowed, true);
  assert.equal(check("a", now).allowed, true);
  assert.equal(check("a", now).allowed, true);
  const blocked = check("a", now + 10_000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.retryAfterSec, 50);
});

test("사람(키)마다 따로 센다", () => {
  const check = createRateLimiter({ limit: 1, windowMs: 60_000 });
  assert.equal(check("a", 0).allowed, true);
  assert.equal(check("a", 0).allowed, false);
  assert.equal(check("b", 0).allowed, true);
});

test("시간 창이 지나면 다시 받는다", () => {
  const check = createRateLimiter({ limit: 1, windowMs: 60_000 });
  assert.equal(check("a", 0).allowed, true);
  assert.equal(check("a", 59_999).allowed, false);
  assert.equal(check("a", 60_000).allowed, true);
});

test("IP는 x-forwarded-for 맨 앞 값을 쓴다", () => {
  assert.equal(
    getClientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" })),
    "1.2.3.4",
  );
  assert.equal(getClientIp(new Headers({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(getClientIp(new Headers()), "unknown");
});
