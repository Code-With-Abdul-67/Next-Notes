import { describe, expect, it } from "vitest";

describe("crypto test harness", () => {
  it("exposes Web Crypto in the Node environment", () => {
    expect(globalThis.crypto).toBeDefined();
    expect(globalThis.crypto.subtle).toBeDefined();
  });
});
