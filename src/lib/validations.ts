import { z } from "zod";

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

// ── Helpers ──────────────────────────────────────────
export function formatZodError(error: z.ZodError): string {
  return error.issues.map((e) => e.message).join(", ");
}
