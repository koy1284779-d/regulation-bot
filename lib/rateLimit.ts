// 호출 횟수 제한: 정해진 시간(창) 안에 같은 사람(키)이 너무 많이 부르면 막는다.
// 서버 메모리에 횟수를 적어 두는 방식이라, 서버가 여러 대로 늘어나면 대마다 따로 센다.
// 그래서 OpenAI 계정의 월 사용 한도와 함께 써야 요금이 확실히 막힌다.

export type RateLimitResult = {
  /** 이번 요청을 받아도 되는지 */
  allowed: boolean;
  /** 막혔을 때, 몇 초 뒤에 다시 시도하면 되는지 */
  retryAfterSec: number;
};

type Bucket = { count: number; resetAt: number };

export function createRateLimiter(options: { limit: number; windowMs: number }) {
  const buckets = new Map<string, Bucket>();

  return function check(key: string, now: number = Date.now()): RateLimitResult {
    // 기한이 지난 기록은 지워서 메모리가 계속 늘지 않게 한다.
    if (buckets.size > 10_000) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
    }

    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return { allowed: true, retryAfterSec: 0 };
    }
    if (bucket.count >= options.limit) {
      return {
        allowed: false,
        retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000),
      };
    }
    bucket.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  };
}

/** 요청 보낸 사람의 IP. Vercel은 x-forwarded-for 맨 앞에 실제 접속 IP를 넣어 준다. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
