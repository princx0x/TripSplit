import { describe, expect, it } from "vitest";
import {
  decodeSessionCookie,
  encodeSessionCookie,
  hashPassword,
  verifyPassword,
} from "@/lib/auth/session";

describe("lib/auth session & password hashing", () => {
  it("hashes and verifies member passwords safely", () => {
    const hash = hashPassword("mySecret123");
    expect(hash).toContain(":");
    expect(verifyPassword("mySecret123", hash)).toBe(true);
    expect(verifyPassword("wrongPassword", hash)).toBe(false);
  });

  it("signs and verifies session cookie payloads and rejects tampering", () => {
    const token = encodeSessionCookie({ "trip-1": "mem-aman" });
    expect(decodeSessionCookie(token)).toEqual({ "trip-1": "mem-aman" });

    const [payload, sig] = token.split(".");
    const tampered = `${payload}x.${sig}`;
    expect(decodeSessionCookie(tampered)).toEqual({});
    expect(decodeSessionCookie("invalid")).toEqual({});
  });
});
