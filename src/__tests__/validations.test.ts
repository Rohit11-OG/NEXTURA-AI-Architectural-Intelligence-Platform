import { describe, it, expect } from "vitest";
import { generateSchema, formatZodError } from "@/lib/validations";

describe("generateSchema", () => {
  it("passes with valid tool and image", () => {
    const result = generateSchema.safeParse({
      tool: "elevation",
      inputImage: "data:image/png;base64,abc123",
    });
    expect(result.success).toBe(true);
  });

  it("fails with invalid tool", () => {
    const result = generateSchema.safeParse({
      tool: "nonexistent",
      inputImage: "data:image/png;base64,abc123",
    });
    expect(result.success).toBe(false);
  });

  it("allows optional prompt and options", () => {
    const result = generateSchema.safeParse({
      tool: "interior",
      inputImage: "base64data",
      prompt: "Modern living room",
      options: { style: "minimalist" },
    });
    expect(result.success).toBe(true);
  });

  it("fails when inputImage is empty", () => {
    const result = generateSchema.safeParse({
      tool: "elevation",
      inputImage: "",
    });
    expect(result.success).toBe(false);
  });

  it("accepts all valid tool types", () => {
    const tools = ["sketch", "elevation", "interior", "enhancement"];
    for (const tool of tools) {
      const result = generateSchema.safeParse({
        tool,
        inputImage: "img_data",
      });
      expect(result.success, `Tool "${tool}" should be valid`).toBe(true);
    }
  });

  it("fails when prompt exceeds 2000 characters", () => {
    const result = generateSchema.safeParse({
      tool: "sketch",
      inputImage: "img_data",
      prompt: "x".repeat(2001),
    });
    expect(result.success).toBe(false);
  });
});

describe("formatZodError", () => {
  it("formats multiple issues into comma-separated string", () => {
    const result = generateSchema.safeParse({
      tool: "bad-tool",
      inputImage: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const msg = formatZodError(result.error);
      expect(msg).toContain(",");
      expect(typeof msg).toBe("string");
    }
  });
});
