const RESET_DEMO_COOLDOWN_MS = 30 * 1000; // 30 seconds
let lastDemoResetAt = 0;

export function checkDemoResetRateLimit(): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  const elapsed = now - lastDemoResetAt;
  if (lastDemoResetAt > 0 && elapsed < RESET_DEMO_COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((RESET_DEMO_COOLDOWN_MS - elapsed) / 1000),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function markDemoResetCalled(): void {
  lastDemoResetAt = Date.now();
}
