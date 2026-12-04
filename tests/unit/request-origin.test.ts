import { describe, expect, it } from "vitest";
import { isSameOrigin } from "@/lib/request-origin";

describe("isSameOrigin", () => {
  it("accepts the published Docker address even when Next.js reports its internal port", () => {
    const request = new Request("http://0.0.0.0:3000/api/queue/check-in", {
      headers: { host: "localhost:3001", origin: "http://localhost:3001" },
    });
    expect(isSameOrigin(request)).toBe(true);
  });

  it("rejects requests from a different site or port", () => {
    for (const origin of ["http://external.example", "http://localhost:3000", "null"]) {
      const request = new Request("http://0.0.0.0:3000/api/queue/check-in", {
        headers: { host: "localhost:3001", origin },
      });
      expect(isSameOrigin(request)).toBe(false);
    }
  });

  it("uses the request URL as a fallback and supports clients that omit Origin", () => {
    const url = "https://carely.example/api/queue/check-in";
    expect(
      isSameOrigin(new Request(url, { headers: { origin: "https://carely.example" } }))
    ).toBe(true);
    expect(isSameOrigin(new Request(url))).toBe(true);
  });
});
