import { describe, expect, it } from "vitest";
import { generateDek } from "@/frontend/lib/crypto/keys";
import { decryptNoteV2, encryptNoteV2 } from "../note";

describe("vault note payload", () => {
  it("round-trips title, content, and tags", async () => {
    const { operationalDek } = await generateDek();
    const payload = { title: "Title", content: "Secret body", tags: "work,personal" };
    const ciphertext = await encryptNoteV2(
      operationalDek,
      "user-1",
      "note-1",
      payload
    );

    await expect(
      decryptNoteV2(operationalDek, "user-1", "note-1", ciphertext)
    ).resolves.toEqual(payload);
  });

  it("fails when the note id does not match the AAD", async () => {
    const { operationalDek } = await generateDek();
    const ciphertext = await encryptNoteV2(operationalDek, "user-1", "note-1", {
      title: "Title",
      content: "Body",
      tags: "",
    });

    await expect(
      decryptNoteV2(operationalDek, "user-1", "note-2", ciphertext)
    ).rejects.toThrow();
  });

  it("fails closed on a non-v2 value", async () => {
    const { operationalDek } = await generateDek();
    await expect(
      decryptNoteV2(operationalDek, "user-1", "note-1", "plaintext")
    ).rejects.toThrow(/v2/);
  });
});
