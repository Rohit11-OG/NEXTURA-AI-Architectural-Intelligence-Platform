import { NextResponse } from "next/server";
import { generateSchema, formatZodError } from "@/lib/validations";
import { generateWithAI } from "@/lib/ai";
import { rateLimit, getRateLimitKey, RATE_LIMITS, rateLimitHeaders } from "@/lib/rate-limit";
import { uploadImage, isUploadConfigured } from "@/lib/upload";

export async function POST(request: Request) {
  try {
    // Rate limit by IP
    const rlKey = getRateLimitKey(request);
    const rl = rateLimit(`generate:${rlKey}`, RATE_LIMITS.generate);
    if (!rl.success) {
      return NextResponse.json(
        { error: "Rate limit reached. Please wait a moment." },
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    const body = await request.json();

    const parsed = generateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const { tool, inputImage, options, prompt } = parsed.data;

    // Call AI provider
    let aiResult;
    let imageUrl = "";
    try {
      aiResult = await generateWithAI({ tool, inputImage, options, prompt });
      imageUrl = aiResult.imageUrl;

      if (isUploadConfigured && aiResult.imageUrl) {
        try {
          const uploaded = await uploadImage(aiResult.imageUrl, {
            folder: `nextura/generations/${tool}`,
          });
          imageUrl = uploaded.url;
        } catch {
          // Keep original URL if upload fails
        }
      }
    } catch (genError) {
      console.error("AI generation failed:", genError);
      return NextResponse.json(
        { error: "Generation failed. Please try again." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      result: {
        imageUrl,
        metadata: aiResult.metadata,
        tool,
        options,
        prompt,
        resolution: (options?.resolution as string) || "2K",
      },
    });
  } catch (error) {
    console.error("Generation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
