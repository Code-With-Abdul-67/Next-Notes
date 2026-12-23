import { describe, expect, it } from "vitest";
import { isSameOrigin } from "../http";

describe("isSameOrigin", () => {
  it("allows a request without an Origin header", () => {
    expect(isSameOrigin(new Request("http://localhost:3000/api/notes"))).toBe(true);
  });

  it("allows the same host and port", () => {
    expect(
      isSameOrigin(
        new Request("http://localhost:3000/api/notes", {
          headers: { origin: "http://localhost:3000" },
        })
      )
    ).toBe(true);
  });

  it("rejects a different host", () => {
    expect(
      isSameOrigin(
        new Request("http://localhost:3000/api/notes", {
          headers: { origin: "https://evil.example" },
        })
      )
    ).toBe(false);
  });

  it("rejects an invalid Origin", () => {
    expect(
      isSameOrigin(
        new Request("http://localhost:3000/api/notes", {
          headers: { origin: "not a url" },
        })
      )
    ).toBe(false);
  });
});
