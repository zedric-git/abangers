import { describe, expect, it } from "vitest";
import { MAX_MESSAGE_CONTENT_LENGTH, sendMessageSchema } from "./message";

const VALID_UUID = "e1b2c3d4-0000-4000-8000-000000000001";
const ANOTHER_VALID_UUID = "a1b2c3d4-0000-4000-8000-000000000001";

describe("sendMessageSchema", () => {
  it("accepts valid message with conversationId", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "Hello, is this room still available?",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.content).toBe("Hello, is this room still available?");
    }
  });

  it("accepts valid message with listingId", () => {
    const result = sendMessageSchema.safeParse({
      listingId: ANOTHER_VALID_UUID,
      content: "Good day po! Inquiring about the studio unit.",
    });
    expect(result.success).toBe(true);
  });

  it("trims whitespace from content", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "   Hello there!   ",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.content).toBe("Hello there!");
    }
  });

  it("rejects empty or whitespace-only content", () => {
    const emptyResult = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "",
    });
    expect(emptyResult.success).toBe(false);

    const whitespaceResult = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "    ",
    });
    expect(whitespaceResult.success).toBe(false);
  });

  it("rejects content exceeding MAX_MESSAGE_CONTENT_LENGTH", () => {
    const tooLong = "a".repeat(MAX_MESSAGE_CONTENT_LENGTH + 1);
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: tooLong,
    });
    expect(result.success).toBe(false);
  });

  it("rejects when both conversationId and listingId are missing", () => {
    const result = sendMessageSchema.safeParse({
      content: "Hello without context",
    });
    expect(result.success).toBe(false);
  });

  it("rejects invalid UUID formats", () => {
    const badConv = sendMessageSchema.safeParse({
      conversationId: "not-a-uuid",
      content: "Hi",
    });
    expect(badConv.success).toBe(false);

    const badList = sendMessageSchema.safeParse({
      listingId: "123",
      content: "Hi",
    });
    expect(badList.success).toBe(false);
  });

  it("accepts message with photo attachment and text", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "Here is the receipt",
      imageUrl: "https://example.com/receipt.jpg",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.imageUrl).toBe("https://example.com/receipt.jpg");
    }
  });

  it("accepts message with photo attachment and empty text", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "",
      imageUrl: "https://example.com/photo.png",
    });
    expect(result.success).toBe(true);
  });

  it("accepts message with document attachment (e.g. PDF, Word, PPT)", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "Please review the lease agreement",
      imageUrl: "https://example.com/lease.pdf",
      fileName: "Lease_Agreement.pdf",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.fileName).toBe("Lease_Agreement.pdf");
      expect(result.data.imageUrl).toBe("https://example.com/lease.pdf");
    }
  });

  it("rejects message when both content and imageUrl are empty", () => {
    const result = sendMessageSchema.safeParse({
      conversationId: VALID_UUID,
      content: "   ",
      imageUrl: null,
    });
    expect(result.success).toBe(false);
  });
});
