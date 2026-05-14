import { describe, it, expect } from "vitest";
import {
  registerSchema,
  generateSchema,
  settingsSchema,
  creditDeductSchema,
  formatZodError,
} from "@/lib/validations";

describe("registerSchema", () => {
  it("passes with valid data", () => {
    const result = registerSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      password: "securepass",
    });
    expect(result.success).toBe(true);
  });

  it("fails with missing name", () => {
    const result = registerSchema.safeParse({
      name: "",
      email: "test@example.com",
      password: "securepass",
    });
    expect(result.success).toBe(false);
  });

  it("fails with invalid email", () => {
    const result = registerSchema.safeParse({
      name: "Test",
      email: "not-an-email",
      password: "securepass",
    });
    expect(result.success).toBe(false);
  });

  it("fails with short password", () => {
    const result = registerSchema.safeParse({
      name: "Test",
      email: "test@example.com",
      password: "12345",
    });
    expect(result.success).toBe(false);
  });

  it("trims and lowercases email", () => {
    const result = registerSchema.safeParse({
      name: " Alice ",
      email: "ALICE@Example.COM",
      password: "securepass",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("alice@example.com");
      expect(result.data.name).toBe("Alice");
    }
  });
});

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
    const tools = [
      "sketch", "elevation", "interior", "enhancement",
    ];
    for (const tool of tools) {
      const result = generateSchema.safeParse({
        tool,
        inputImage: "img_data",
      });
      expect(result.success, `Tool "${tool}" should be valid`).toBe(true);
    }
  });
});

describe("settingsSchema", () => {
  it("parses profile update", () => {
    const result = settingsSchema.safeParse({
      action: "profile",
      name: "Alice",
      email: "alice@test.com",
    });
    expect(result.success).toBe(true);
  });

  it("parses password update", () => {
    const result = settingsSchema.safeParse({
      action: "password",
      currentPassword: "oldpass",
      newPassword: "newpass123",
    });
    expect(result.success).toBe(true);
  });

  it("fails on unknown action", () => {
    const result = settingsSchema.safeParse({
      action: "delete",
    });
    expect(result.success).toBe(false);
  });
});

describe("creditDeductSchema", () => {
  it("passes with valid integer", () => {
    const result = creditDeductSchema.safeParse({ amount: 5 });
    expect(result.success).toBe(true);
  });

  it("fails with negative amount", () => {
    const result = creditDeductSchema.safeParse({ amount: -1 });
    expect(result.success).toBe(false);
  });

  it("fails with zero", () => {
    const result = creditDeductSchema.safeParse({ amount: 0 });
    expect(result.success).toBe(false);
  });
});

describe("formatZodError", () => {
  it("formats multiple issues into comma-separated string", () => {
    const result = registerSchema.safeParse({
      name: "",
      email: "bad",
      password: "x",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const msg = formatZodError(result.error);
      expect(msg).toContain(",");
      expect(typeof msg).toBe("string");
    }
  });
});
