import { z } from "zod";

// ── Auth ─────────────────────────────────────────────
export const registerSchema = z.object({
  name: z
    .string()
    .min(1, "Name is required")
    .max(100, "Name must be under 100 characters")
    .trim(),
  email: z
    .string()
    .email("Invalid email address")
    .max(255, "Email must be under 255 characters")
    .toLowerCase()
    .trim(),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password must be under 128 characters"),
});

// ── Generate ─────────────────────────────────────────
const VALID_TOOLS = [
  "elevation",
  "interior",
  "sketch",
  "enhancement",
] as const;

export const generateSchema = z.object({
  tool: z.enum(VALID_TOOLS, { message: "Invalid tool" }),
  inputImage: z
    .string()
    .min(1, "Input image is required")
    .max(10_000_000, "Image data too large"), // ~10 MB base64
  options: z.record(z.string(), z.unknown()).optional(),
  prompt: z.string().max(2000, "Prompt must be under 2000 characters").optional(),
});

// ── Settings ─────────────────────────────────────────
export const profileUpdateSchema = z.object({
  action: z.literal("profile"),
  name: z
    .string()
    .min(1, "Name is required")
    .max(100, "Name must be under 100 characters")
    .trim(),
  email: z
    .string()
    .email("Invalid email address")
    .max(255, "Email must be under 255 characters")
    .toLowerCase()
    .trim(),
});

export const passwordUpdateSchema = z.object({
  action: z.literal("password"),
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(6, "New password must be at least 6 characters")
    .max(128, "Password must be under 128 characters"),
});

export const settingsSchema = z.discriminatedUnion("action", [
  profileUpdateSchema,
  passwordUpdateSchema,
]);

// ── Credits ──────────────────────────────────────────
export const creditDeductSchema = z.object({
  amount: z
    .number()
    .int("Amount must be a whole number")
    .positive("Amount must be positive")
    .max(10000, "Amount too large"),
});

// ── Helpers ──────────────────────────────────────────
export function formatZodError(error: z.ZodError): string {
  return error.issues.map((e) => e.message).join(", ");
}
