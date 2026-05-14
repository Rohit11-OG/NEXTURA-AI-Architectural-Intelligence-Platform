import { imageSize } from "image-size";
import { Jimp } from "jimp";

/**
 * AI Provider Abstraction Layer
 *
 * Priority order for all tools:
 *   1. Hybrid mode (fine-tuned -> FLUX refine) when both are configured
 *   2. Fine-tuned model (dvarchMultiPrompt) via local inference server
 *   3. NVIDIA FLUX API (if configured)
 *   4. Stability AI
 *   5. Replicate
 *   6. OpenAI (DALL-E / GPT-4o-vision)
 *   7. Mock fallback
 *
 * To activate a provider, set its config in .env:
 *   INFERENCE_URL             → Fine-tuned model server (primary)
 *   REPLICATE_API_TOKEN       → Replicate
 *   STABILITY_API_KEY         → Stability AI
 *   OPENAI_API_KEY            → OpenAI
 *   NVAPI_KEY                 → NVIDIA FLUX API
 *   FAL_KEY                   → Fal.ai
 */

// ── Types ────────────────────────────────────────────
export interface GenerationInput {
  tool: string;
  inputImage: string; // base64 or URL
  options?: Record<string, unknown>;
  prompt?: string;
}

export interface GenerationOutput {
  imageUrl: string;
  metadata?: Record<string, unknown>;
}

type ProviderHandler = (input: GenerationInput) => Promise<GenerationOutput>;

// ── Provider Configs ─────────────────────────────────
const INFERENCE_URL = process.env.INFERENCE_URL || "";
const REPLICATE_TOKEN = process.env.REPLICATE_API_TOKEN || "";
const STABILITY_KEY = process.env.STABILITY_API_KEY || "";
const OPENAI_KEY = process.env.OPENAI_API_KEY || "";
const NVAPI_KEY = process.env.NVAPI_KEY || process.env.NVIDIA_API_KEY || "";
const NVAPI_FLUX_MODEL =
  process.env.NVAPI_FLUX_MODEL || "black-forest-labs/flux.2-klein-4b";
const NVAPI_FLUX_URL =
  process.env.NVAPI_FLUX_URL || `https://ai.api.nvidia.com/v1/genai/${NVAPI_FLUX_MODEL}`;
const FAL_KEY = process.env.FAL_KEY || "";

export const isAIConfigured =
  !!INFERENCE_URL ||
  !!NVAPI_KEY ||
  !!REPLICATE_TOKEN ||
  !!STABILITY_KEY ||
  !!OPENAI_KEY ||
  !!FAL_KEY;

// ── Fine-Tuned Model Handler ─────────────────────────
// Calls the local inference server running dvarchMultiPrompt
async function callFineTuned(input: GenerationInput): Promise<GenerationOutput> {
  const quality = getQualityMode(input.options);
  const baseSteps = getToolSteps(input.tool);
  const baseGuidance = getToolGuidance(input.tool);
  const steps = getQualityAdjustedSteps(baseSteps, quality);
  const guidance = getQualityAdjustedGuidance(baseGuidance, quality);

  const body = {
    tool: input.tool,
    prompt: input.prompt || null,
    input_image: input.inputImage || null,
    options: sanitizeOptionsForModel(input.options) || null,
    // Use tool-specific defaults for strength and steps
    strength: getToolStrength(input.tool),
    num_steps: steps,
    guidance_scale: guidance,
    width: getResolutionWidth(input.options?.resolution as string),
    height: getResolutionHeight(input.options?.resolution as string),
  };

  const res = await fetch(`${INFERENCE_URL}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(180_000), // 3 min timeout for generation
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(`Inference server error: ${err.detail || res.statusText}`);
  }

  const data = await res.json();
  const upstreamMeta = (data.metadata || {}) as Record<string, unknown>;
  return {
    imageUrl: data.image_url,
    metadata: {
      ...upstreamMeta,
      provider: "fine-tuned-local",
      quality,
      steps,
      guidance_scale: guidance,
    },
  };
}

// Tool-specific img2img strength (how much to transform the input)
function getToolStrength(tool: string): number {
  const strengths: Record<string, number> = {
    elevation: 0.75,
    interior: 0.80,
    sketch: 0.65,        // Tight structural fidelity — colorize while matching exact sketch layout
    enhancement: 0.55,   // Moderate — enhance without losing original character
  };
  return strengths[tool] ?? 0.75;
}

// Tool-specific inference steps (more steps = better quality)
function getToolSteps(tool: string): number {
  const steps: Record<string, number> = {
    sketch: 40,          // More steps for sketch → render quality
    elevation: 35,
    interior: 35,
    enhancement: 25,
  };
  return steps[tool] ?? 30;
}

// Tool-specific guidance scale (how closely to follow the prompt)
function getToolGuidance(tool: string): number {
  const guidance: Record<string, number> = {
    sketch: 9.0,         // Strong prompt adherence for sketch conversion
    elevation: 7.5,
    interior: 8.0,
    enhancement: 6.5,
  };
  return guidance[tool] ?? 7.5;
}

type QualityMode = "fast" | "best";

function getQualityMode(options?: Record<string, unknown>): QualityMode {
  return options?.quality === "fast" ? "fast" : "best";
}

function getQualityAdjustedSteps(baseSteps: number, quality: QualityMode): number {
  return quality === "fast" ? Math.max(12, Math.round(baseSteps * 0.7)) : baseSteps;
}

function getQualityAdjustedGuidance(baseGuidance: number, quality: QualityMode): number {
  return quality === "fast" ? Math.max(5.5, baseGuidance - 0.8) : baseGuidance;
}

function sanitizeOptionsForModel(
  options?: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!options) return undefined;
  const cleaned = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => {
      if (value === null || value === undefined || value === "") return false;
      // Internal control flags should not leak into prompt templates.
      if (
        key === "quality" ||
        key === "preprocessed" ||
        key === "autoRetryAttempt" ||
        key === "resolution"
      ) {
        return false;
      }
      return true;
    })
  );
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

// Resolution helpers
function getResolutionWidth(resolution?: string): number {
  const widths: Record<string, number> = { "1080p": 576, "2K": 768, "4K": 1024 };
  return widths[resolution || "2K"] || 768;
}

function getResolutionHeight(resolution?: string): number {
  const heights: Record<string, number> = { "1080p": 576, "2K": 768, "4K": 1024 };
  return heights[resolution || "2K"] || 768;
}

// Check if inference server is reachable
async function isInferenceAvailable(): Promise<boolean> {
  if (!INFERENCE_URL) return false;
  try {
    const res = await fetch(`${INFERENCE_URL}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return data.model_loaded === true;
  } catch {
    return false;
  }
}

function stripDataUrl(input: string): string {
  if (input.startsWith("data:") && input.includes(",")) {
    return input.split(",", 2)[1] ?? input;
  }
  return input;
}

function ensureDataUrl(input: string): string {
  if (input.startsWith("data:image/")) return input;
  return `data:image/png;base64,${input}`;
}

function dataUrlToBlob(input: string): Blob {
  const dataUrl = ensureDataUrl(input);
  const [meta, b64] = dataUrl.split(",", 2);
  const mimeMatch = /^data:(.*?);base64$/i.exec(meta ?? "");
  const mime = mimeMatch?.[1] || "image/png";
  const binary = Buffer.from(b64 ?? "", "base64");
  return new Blob([binary], { type: mime });
}

function dataUrlToBuffer(input: string): Buffer {
  return Buffer.from(stripDataUrl(input), "base64");
}

function bufferToDataUrl(buffer: Buffer, mime = "image/png"): string {
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

async function preprocessInputForInference(input: GenerationInput): Promise<GenerationInput> {
  try {
    const originalBuffer = dataUrlToBuffer(input.inputImage);
    const img = await Jimp.read(originalBuffer);
    const targetW = getResolutionWidth(input.options?.resolution as string);
    const targetH = getResolutionHeight(input.options?.resolution as string);

    // Resize strategy: keep enough detail, cap very large uploads.
    const maxDim = Math.max(img.bitmap.width, img.bitmap.height);
    if (maxDim > 2048) {
      img.scale(2048 / maxDim);
    }
    const minDim = Math.min(img.bitmap.width, img.bitmap.height);
    if (minDim < 640) {
      img.scale(640 / Math.max(1, minDim));
    }

    // Global normalization for stable generation.
    img.normalize().contrast(0.08);

    // Sketch-specific cleanup improves line consistency before render conversion.
    if (input.tool === "sketch") {
      img.greyscale().contrast(0.3).posterize(6);
    }

    // Soft alignment to target canvas ratio before model-side resize.
    const ratio = targetW / targetH;
    const currentRatio = img.bitmap.width / Math.max(1, img.bitmap.height);
    if (Math.abs(currentRatio - ratio) > 0.15) {
      if (currentRatio > ratio) {
        const newW = Math.round(img.bitmap.height * ratio);
        const x = Math.max(0, Math.round((img.bitmap.width - newW) / 2));
        img.crop({ x, y: 0, w: newW, h: img.bitmap.height });
      } else {
        const newH = Math.round(img.bitmap.width / ratio);
        const y = Math.max(0, Math.round((img.bitmap.height - newH) / 2));
        img.crop({ x: 0, y, w: img.bitmap.width, h: newH });
      }
    }

    const processedBuffer = await img.getBuffer("image/png");
    const processedInput = bufferToDataUrl(Buffer.from(processedBuffer), "image/png");
    return {
      ...input,
      inputImage: processedInput,
      options: {
        ...(input.options || {}),
        preprocessed: true,
      },
    };
  } catch (err) {
    console.warn("Input preprocessing skipped due to decode/process error:", err);
    return input;
  }
}

interface OutputScore {
  total: number;
  sharpness: number;
  exposure: number;
  clippingPenalty: number;
  artifactPenalty: number;
}

async function scoreGeneratedImage(imageUrl: string): Promise<OutputScore> {
  try {
    const buffer = dataUrlToBuffer(imageUrl);
    const img = await Jimp.read(buffer);
    const { width, height, data } = img.bitmap;
    const stepX = Math.max(1, Math.floor(width / 160));
    const stepY = Math.max(1, Math.floor(height / 160));

    let luminanceSum = 0;
    let luminanceSqSum = 0;
    let clipped = 0;
    let samples = 0;
    let edgeAccum = 0;
    let edgeSamples = 0;

    for (let y = stepY; y < height; y += stepY) {
      for (let x = stepX; x < width; x += stepX) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        luminanceSum += l;
        luminanceSqSum += l * l;
        if (l < 8 || l > 247) clipped += 1;
        samples += 1;

        const leftIdx = (y * width + Math.max(0, x - stepX)) * 4;
        const upIdx = (Math.max(0, y - stepY) * width + x) * 4;
        const lLeft =
          0.2126 * data[leftIdx] + 0.7152 * data[leftIdx + 1] + 0.0722 * data[leftIdx + 2];
        const lUp = 0.2126 * data[upIdx] + 0.7152 * data[upIdx + 1] + 0.0722 * data[upIdx + 2];
        edgeAccum += Math.abs(l - lLeft) + Math.abs(l - lUp);
        edgeSamples += 2;
      }
    }

    if (samples === 0 || edgeSamples === 0) {
      return { total: 0.45, sharpness: 0.45, exposure: 0.5, clippingPenalty: 0.2, artifactPenalty: 0.2 };
    }

    const mean = luminanceSum / samples;
    const variance = Math.max(0, luminanceSqSum / samples - mean * mean);
    const std = Math.sqrt(variance);
    const sharpness = clamp01((edgeAccum / edgeSamples) / 48);
    const exposure = clamp01(1 - Math.abs(mean - 127) / 127);
    const dynamicRange = clamp01(std / 64);
    const clippingPenalty = clamp01(clipped / samples);
    const entropy = estimateEntropy(buffer);
    const artifactPenalty = clamp01((entropy - 0.975) * 7);

    const total = clamp01(
      0.4 * sharpness +
        0.25 * exposure +
        0.2 * dynamicRange -
        0.1 * clippingPenalty -
        0.05 * artifactPenalty
    );

    return { total, sharpness, exposure, clippingPenalty, artifactPenalty };
  } catch {
    return { total: 0.42, sharpness: 0.42, exposure: 0.5, clippingPenalty: 0.25, artifactPenalty: 0.25 };
  }
}

interface InputQualityMetrics {
  width: number;
  height: number;
  byteSize: number;
  entropy: number;
  edgeProxy: number;
  sizeScore: number;
  qualityScore: number;
}

interface RoutingProfile {
  metrics: InputQualityMetrics;
  confidence: {
    local: number;
    flux: number;
    stability: number;
    replicate: number;
    openai: number;
  };
  useFluxRefine: boolean;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function estimateEntropy(bytes: Buffer): number {
  if (bytes.length === 0) return 0;
  const histogram = new Array<number>(256).fill(0);
  const sampleStep = Math.max(1, Math.floor(bytes.length / 12_000));
  let total = 0;
  for (let i = 0; i < bytes.length; i += sampleStep) {
    histogram[bytes[i]] += 1;
    total += 1;
  }
  let entropy = 0;
  for (const count of histogram) {
    if (count === 0) continue;
    const p = count / total;
    entropy -= p * Math.log2(p);
  }
  return entropy / 8; // normalize 0..1
}

function estimateEdgeProxy(bytes: Buffer): number {
  if (bytes.length < 2) return 0;
  const sampleStep = Math.max(1, Math.floor(bytes.length / 10_000));
  let totalDiff = 0;
  let count = 0;
  for (let i = sampleStep; i < bytes.length; i += sampleStep) {
    totalDiff += Math.abs(bytes[i] - bytes[i - sampleStep]);
    count += 1;
  }
  if (count === 0) return 0;
  return clamp01(totalDiff / (count * 255));
}

function extractInputQualityMetrics(inputImage: string): InputQualityMetrics {
  try {
    const bytes = Buffer.from(stripDataUrl(inputImage), "base64");
    const dims = imageSize(bytes);
    const width = dims.width ?? 0;
    const height = dims.height ?? 0;
    const minDimension = Math.min(width || 512, height || 512);
    const sizeScore = clamp01(minDimension / 1024);
    const entropy = estimateEntropy(bytes);
    const edgeProxy = estimateEdgeProxy(bytes);
    const edgeScore = clamp01((edgeProxy - 0.08) / 0.28);
    const entropyPenalty = clamp01((entropy - 0.92) / 0.08);
    const qualityScore = clamp01(0.5 * sizeScore + 0.5 * edgeScore - 0.2 * entropyPenalty);
    return {
      width,
      height,
      byteSize: bytes.length,
      entropy,
      edgeProxy,
      sizeScore,
      qualityScore,
    };
  } catch {
    return {
      width: 0,
      height: 0,
      byteSize: 0,
      entropy: 0.5,
      edgeProxy: 0.2,
      sizeScore: 0.5,
      qualityScore: 0.45,
    };
  }
}

function getRoutingProfile(input: GenerationInput): RoutingProfile {
  const qualityMode = getQualityMode(input.options);
  const metrics = extractInputQualityMetrics(input.inputImage);

  const toolBias: Record<string, { local: number; flux: number; stability: number }> = {
    sketch: { local: 0.82, flux: 0.72, stability: 0.62 },
    elevation: { local: 0.78, flux: 0.76, stability: 0.60 },
    interior: { local: 0.74, flux: 0.80, stability: 0.68 },
    enhancement: { local: 0.72, flux: 0.78, stability: 0.75 },
  };
  const bias = toolBias[input.tool] ?? { local: 0.7, flux: 0.7, stability: 0.65 };

  const lowSizeBoost = metrics.byteSize < 130_000 ? 0.12 : 0;
  const noisyPenalty = metrics.entropy > 0.95 ? 0.18 : 0;

  const local = clamp01(bias.local + metrics.qualityScore * 0.22 - noisyPenalty * 0.4);
  const flux = clamp01(bias.flux + metrics.sizeScore * 0.18 + metrics.edgeProxy * 0.18 - noisyPenalty);
  const stability = clamp01(
    bias.stability + (1 - metrics.qualityScore) * 0.22 + lowSizeBoost + noisyPenalty * 0.25
  );
  const replicate = clamp01(0.55 + metrics.qualityScore * 0.2);
  const openai = clamp01(0.4 + metrics.sizeScore * 0.1);

  const useFluxRefine =
    input.tool !== "sketch" &&
    qualityMode === "best" &&
    flux >= 0.45 &&
    metrics.sizeScore >= 0.3 &&
    metrics.entropy <= 0.985;

  return {
    metrics,
    confidence: { local, flux, stability, replicate, openai },
    useFluxRefine,
  };
}

function buildFluxPrompt(input: GenerationInput): string {
  const toolPrompt = input.prompt?.trim();
  const optionsText = input.options
    ? Object.entries(input.options)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .join(", ")
    : "";
  const base = `professional architectural render for ${input.tool}`;
  if (toolPrompt && optionsText) return `${base}, ${toolPrompt}, ${optionsText}`;
  if (toolPrompt) return `${base}, ${toolPrompt}`;
  if (optionsText) return `${base}, ${optionsText}`;
  return base;
}

function parseFluxImage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;

  if (typeof obj.image_url === "string" && obj.image_url.length > 0) return obj.image_url;
  if (typeof obj.image === "string" && obj.image.length > 0) return ensureDataUrl(obj.image);
  if (typeof obj.b64_json === "string" && obj.b64_json.length > 0) return ensureDataUrl(obj.b64_json);

  if (Array.isArray(obj.artifacts) && obj.artifacts.length > 0) {
    const first = obj.artifacts[0] as Record<string, unknown>;
    const b64 = first?.base64 ?? first?.b64_json ?? first?.image;
    if (typeof b64 === "string" && b64.length > 0) return ensureDataUrl(b64);
  }

  if (Array.isArray(obj.data) && obj.data.length > 0) {
    const first = obj.data[0] as Record<string, unknown>;
    const b64 = first?.b64_json ?? first?.image;
    const url = first?.url;
    if (typeof b64 === "string" && b64.length > 0) return ensureDataUrl(b64);
    if (typeof url === "string" && url.length > 0) return url;
  }

  return null;
}

function buildHybridRefinePrompt(input: GenerationInput): string {
  const userPrompt = input.prompt?.trim();
  const base = `refine this ${input.tool} render, preserve composition and structure, improve realism, materials, lighting, sharpness`;
  return userPrompt ? `${base}. Additional intent: ${userPrompt}` : base;
}

async function callNvidiaFlux(input: GenerationInput): Promise<GenerationOutput> {
  const quality = getQualityMode(input.options);
  const fluxSteps = quality === "fast" ? 2 : 4;
  const body: Record<string, unknown> = {
    prompt: buildFluxPrompt(input),
    // Hosted NVAPI FLUX endpoint enforces a compact schema.
    steps: fluxSteps,
    width: getResolutionWidth(input.options?.resolution as string),
    height: getResolutionHeight(input.options?.resolution as string),
    seed: Math.floor(Math.random() * 1_000_000_000),
  };

  if (input.inputImage) {
    body.image = stripDataUrl(input.inputImage);
  }

  const res = await fetch(NVAPI_FLUX_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${NVAPI_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`NVIDIA FLUX error: ${msg || res.statusText}`);
  }

  const data = await res.json().catch(() => ({}));
  const imageUrl = parseFluxImage(data);
  if (!imageUrl) {
    throw new Error("NVIDIA FLUX did not return an image");
  }

  return {
    imageUrl,
    metadata: {
      provider: "nvidia-flux",
      model: NVAPI_FLUX_MODEL,
      quality,
      steps: fluxSteps,
    },
  };
}

// ── Replicate Handler ────────────────────────────────
async function callReplicate(
  model: string,
  input: Record<string, unknown>
): Promise<string> {
  // Create prediction
  const createRes = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${REPLICATE_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ model, input }),
  });

  if (!createRes.ok) {
    const err = await createRes.json();
    throw new Error(`Replicate error: ${err.detail || createRes.statusText}`);
  }

  let prediction = await createRes.json();

  // Poll until complete (max 120s)
  const deadline = Date.now() + 120_000;
  while (
    prediction.status !== "succeeded" &&
    prediction.status !== "failed" &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    const pollRes = await fetch(
      `https://api.replicate.com/v1/predictions/${prediction.id}`,
      { headers: { Authorization: `Bearer ${REPLICATE_TOKEN}` } }
    );
    prediction = await pollRes.json();
  }

  if (prediction.status === "failed") {
    throw new Error(`Replicate prediction failed: ${prediction.error}`);
  }

  // Output is typically an array of URLs or a single URL
  const output = prediction.output;
  return Array.isArray(output) ? output[0] : output;
}

// ── Stability AI Handler ─────────────────────────────
async function callStability(
  endpoint: string,
  inputImage: string,
  prompt: string
): Promise<string> {
  const formData = new FormData();
  formData.append("image", dataUrlToBlob(inputImage), "input.png");
  formData.append("prompt", prompt);

  const res = await fetch(
    `https://api.stability.ai/v2beta/${endpoint}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${STABILITY_KEY}`,
        Accept: "image/*",
      },
      body: formData,
    }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Stability AI error: ${err}`);
  }

  // Response is raw image bytes — convert to base64 data URL
  const buffer = await res.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");
  return `data:image/png;base64,${base64}`;
}

// ── OpenAI Handler ───────────────────────────────────
async function callOpenAI(
  prompt: string,
  imageUrl?: string
): Promise<string> {
  const body: Record<string, unknown> = {
    model: "dall-e-3",
    prompt,
    n: 1,
    size: "1024x1024",
    response_format: "url",
  };

  // For image editing / vision, use GPT-4o with vision
  if (imageUrl) {
    const visionRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENAI_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
        max_tokens: 1000,
      }),
    });

    if (!visionRes.ok) throw new Error("OpenAI vision call failed");
    const visionData = await visionRes.json();
    // Vision analysis returns text, not an image — fall through to DALL-E
    body.prompt = `${prompt}. Context: ${visionData.choices?.[0]?.message?.content || ""}`;
  }

  const res = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENAI_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(`OpenAI error: ${err.error?.message || res.statusText}`);
  }

  const data = await res.json();
  return data.data[0]?.url || data.data[0]?.b64_json;
}

// ── Tool → Provider Routing ──────────────────────────
// Priority: Fine-tuned model/Hybrid → FLUX → Stability → Replicate → OpenAI → mock
// The fine-tuned model is always tried first for ALL tools.

async function withFineTunedFallback(
  input: GenerationInput,
  fallback: () => Promise<GenerationOutput>
): Promise<GenerationOutput> {
  // Try fine-tuned model first
  if (INFERENCE_URL) {
    const available = await isInferenceAvailable();
    if (available) {
      try {
        return await callFineTuned(input);
      } catch (err) {
        console.warn("Fine-tuned model failed, falling back:", err);
      }
    }
  }
  // Fall back to existing providers
  return fallback();
}

async function withFluxFallback(
  input: GenerationInput,
  fallback: () => Promise<GenerationOutput>,
  allowAttempt = true
): Promise<GenerationOutput> {
  if (allowAttempt && NVAPI_KEY) {
    try {
      return await callNvidiaFlux(input);
    } catch (err) {
      console.warn("NVIDIA FLUX failed, falling back:", err);
    }
  }
  return fallback();
}

async function withHybridQualityFallback(
  input: GenerationInput,
  fallback: () => Promise<GenerationOutput>,
  routing = getRoutingProfile(input)
): Promise<GenerationOutput> {
  // Best quality path: local fine-tuned output -> FLUX refinement pass
  if (INFERENCE_URL && NVAPI_KEY) {
    const available = await isInferenceAvailable();
    if (available) {
      try {
        const baseOutput = await callFineTuned(input);
        if (routing.useFluxRefine) {
          try {
            const refined = await callNvidiaFlux({
              ...input,
              inputImage: baseOutput.imageUrl,
              prompt: buildHybridRefinePrompt(input),
            });
            return {
              imageUrl: refined.imageUrl,
              metadata: {
                provider: "hybrid-finetuned-flux",
                pipeline: "fine-tuned-local -> nvidia-flux",
                stages: ["fine-tuned-local", "nvidia-flux"],
                routing,
                base: baseOutput.metadata || { provider: "fine-tuned" },
                refine: refined.metadata || { provider: "nvidia-flux" },
              },
            };
          } catch (fluxErr) {
            console.warn("Hybrid refinement failed, returning fine-tuned output:", fluxErr);
            return {
              ...baseOutput,
              metadata: {
                ...(baseOutput.metadata || {}),
                routing,
                pipeline: "fine-tuned-local",
                stages: ["fine-tuned-local"],
              },
            };
          }
        }
        return {
          ...baseOutput,
          metadata: {
            ...(baseOutput.metadata || {}),
            routing,
            pipeline: "fine-tuned-local",
            stages: ["fine-tuned-local"],
          },
        };
      } catch (fineTunedErr) {
        console.warn("Fine-tuned stage failed in hybrid mode:", fineTunedErr);
      }
    }
  }

  // Standard fallback chain
  return withFineTunedFallback(input, () =>
    withFluxFallback(input, fallback, routing.confidence.flux >= 0.35)
  );
}

async function runProviderChain(
  providers: Array<() => Promise<GenerationOutput>>,
  finalFallback: () => Promise<GenerationOutput>
): Promise<GenerationOutput> {
  for (const provider of providers) {
    try {
      return await provider();
    } catch (err) {
      console.warn("Provider in chain failed, trying next:", err);
    }
  }
  return finalFallback();
}

const TOOL_HANDLERS: Record<string, ProviderHandler> = {
  elevation: async (input) => {
    const routing = getRoutingProfile(input);
    return withHybridQualityFallback(input, async () => {
      return runProviderChain(
        [
          async () => {
            if (routing.confidence.stability < 0.35) {
              throw new Error("Stability skipped by routing confidence");
            }
            if (!STABILITY_KEY) throw new Error("Stability not configured");
            const prompt = input.prompt || "photorealistic architectural elevation";
            const url = await callStability("stable-image/generate/sd3", input.inputImage, prompt);
            return { imageUrl: url, metadata: { provider: "stability-ai", stages: ["stability-ai"], routing } };
          },
          async () => {
            if (routing.confidence.replicate < 0.35) {
              throw new Error("Replicate skipped by routing confidence");
            }
            if (!REPLICATE_TOKEN) throw new Error("Replicate not configured");
            const url = await callReplicate("adirik/interior-design:latest", {
              image: input.inputImage,
              prompt: input.prompt || "architectural elevation rendering",
            });
            return { imageUrl: url, metadata: { provider: "replicate", stages: ["replicate"], routing } };
          },
          async () => {
            if (routing.confidence.openai < 0.45) {
              throw new Error("OpenAI skipped by routing confidence");
            }
            if (!OPENAI_KEY) throw new Error("OpenAI not configured");
            const url = await callOpenAI(
              input.prompt || "Photorealistic architectural building elevation rendering",
              input.inputImage
            );
            return { imageUrl: url, metadata: { provider: "openai", stages: ["openai"], routing } };
          },
        ],
        () => mockGenerate(input)
      );
    }, routing);
  },

  interior: async (input) => {
    const routing = getRoutingProfile(input);
    return withHybridQualityFallback(input, async () => {
      return runProviderChain(
        [
          async () => {
            if (routing.confidence.stability < 0.35) {
              throw new Error("Stability skipped by routing confidence");
            }
            if (!STABILITY_KEY) throw new Error("Stability not configured");
            const prompt =
              input.prompt ||
              `${(input.options?.style as string) || "modern"} interior architectural render`;
            const url = await callStability("stable-image/generate/sd3", input.inputImage, prompt);
            return { imageUrl: url, metadata: { provider: "stability-ai", stages: ["stability-ai"], routing } };
          },
          async () => {
            if (routing.confidence.replicate < 0.35) {
              throw new Error("Replicate skipped by routing confidence");
            }
            if (!REPLICATE_TOKEN) throw new Error("Replicate not configured");
            const url = await callReplicate("adirik/interior-design:latest", {
              image: input.inputImage,
              prompt:
                input.prompt ||
                `${(input.options?.style as string) || "modern"} interior design rendering`,
            });
            return { imageUrl: url, metadata: { provider: "replicate", stages: ["replicate"], routing } };
          },
          async () => {
            if (routing.confidence.openai < 0.45) {
              throw new Error("OpenAI skipped by routing confidence");
            }
            if (!OPENAI_KEY) throw new Error("OpenAI not configured");
            const url = await callOpenAI(
              input.prompt || `${(input.options?.style as string) || "modern"} interior design photo`,
              input.inputImage
            );
            return { imageUrl: url, metadata: { provider: "openai", stages: ["openai"], routing } };
          },
        ],
        () => mockGenerate(input)
      );
    }, routing);
  },

  sketch: async (input) => {
    const routing = getRoutingProfile(input);
    return withHybridQualityFallback(input, async () => {
      return runProviderChain(
        [
          async () => {
            if (routing.confidence.stability < 0.35) {
              throw new Error("Stability skipped by routing confidence");
            }
            if (!STABILITY_KEY) throw new Error("Stability not configured");
            const prompt =
              input.prompt || "photorealistic architectural render from sketch, detailed building design";
            const url = await callStability("stable-image/generate/sd3", input.inputImage, prompt);
            return { imageUrl: url, metadata: { provider: "stability-ai", stages: ["stability-ai"], routing } };
          },
          async () => {
            if (routing.confidence.replicate < 0.35) {
              throw new Error("Replicate skipped by routing confidence");
            }
            if (!REPLICATE_TOKEN) throw new Error("Replicate not configured");
            const url = await callReplicate("stability-ai/sdxl:latest", {
              image: input.inputImage,
              prompt:
                input.prompt || "photorealistic architectural render from sketch, detailed building design",
            });
            return { imageUrl: url, metadata: { provider: "replicate", stages: ["replicate"], routing } };
          },
          async () => {
            if (routing.confidence.openai < 0.45) {
              throw new Error("OpenAI skipped by routing confidence");
            }
            if (!OPENAI_KEY) throw new Error("OpenAI not configured");
            const url = await callOpenAI(
              input.prompt ||
                "Transform this architectural sketch into a photorealistic render with realistic materials, lighting, and landscaping",
              input.inputImage
            );
            return { imageUrl: url, metadata: { provider: "openai", stages: ["openai"], routing } };
          },
        ],
        () => mockGenerate(input)
      );
    }, routing);
  },

  enhancement: async (input) => {
    const routing = getRoutingProfile(input);
    return withHybridQualityFallback(input, async () => {
      return runProviderChain(
        [
          async () => {
            if (routing.confidence.stability < 0.35) {
              throw new Error("Stability skipped by routing confidence");
            }
            if (!STABILITY_KEY) throw new Error("Stability not configured");
            const prompt =
              input.prompt || "enhanced architectural image with improved lighting and detail";
            const url = await callStability("stable-image/generate/sd3", input.inputImage, prompt);
            return { imageUrl: url, metadata: { provider: "stability-ai", stages: ["stability-ai"], routing } };
          },
          async () => {
            if (routing.confidence.replicate < 0.35) {
              throw new Error("Replicate skipped by routing confidence");
            }
            if (!REPLICATE_TOKEN) throw new Error("Replicate not configured");
            const url = await callReplicate("nightmareai/real-esrgan:latest", {
              image: input.inputImage,
              scale: 2,
            });
            return { imageUrl: url, metadata: { provider: "replicate", stages: ["replicate"], routing } };
          },
        ],
        () => mockGenerate(input)
      );
    }, routing);
  },
};

// ── Mock fallback (no API keys configured) ───────────
async function mockGenerate(input: GenerationInput): Promise<GenerationOutput> {
  // Simulate processing time
  await new Promise((r) => setTimeout(r, 2000));
  return {
    imageUrl: input.inputImage, // Return the original as placeholder
    metadata: {
      mock: true,
      message: "No AI provider configured. Set INFERENCE_URL or API keys in .env to enable real generation.",
    },
  };
}

// ── Public API ───────────────────────────────────────
export async function generateWithAI(input: GenerationInput): Promise<GenerationOutput> {
  const handler = TOOL_HANDLERS[input.tool];
  if (!handler) {
    return mockGenerate(input);
  }

  const preprocessed = await preprocessInputForInference(input);
  let result = await handler(preprocessed);
  let score = await scoreGeneratedImage(result.imageUrl);

  const thresholdByTool: Record<string, number> = {
    sketch: 0.43,
    elevation: 0.47,
    interior: 0.46,
    enhancement: 0.45,
  };
  const threshold = thresholdByTool[input.tool] ?? 0.46;
  const alreadyRetried = Boolean(preprocessed.options?.autoRetryAttempt);
  const shouldRetry =
    score.total < threshold &&
    !alreadyRetried &&
    (input.tool !== "sketch" || score.total < 0.36);

  if (shouldRetry) {
    const firstPassScore = score.total;
    const retryInput: GenerationInput = {
      ...preprocessed,
      prompt:
        input.tool === "sketch"
          ? `${preprocessed.prompt || ""} preserve exact sketch layout, cleaner lines, realistic materials.`.trim()
          : `${preprocessed.prompt || ""} Improve sharpness, balanced exposure, cleaner edges, fewer artifacts.`.trim(),
      options: {
        ...(preprocessed.options || {}),
        quality: "best",
        autoRetryAttempt: 1,
      },
    };

    const retryResult = await handler(retryInput);
    const retryScore = await scoreGeneratedImage(retryResult.imageUrl);
    const retrySelected = retryScore.total >= score.total;
    if (retrySelected) {
      result = retryResult;
      score = retryScore;
    }

    return {
      ...result,
      metadata: {
        ...(result.metadata || {}),
        preprocessing: {
          applied: true,
          tool: input.tool,
        },
        outputScore: score,
        autoRetry: {
          attempted: true,
          selected: retrySelected ? "retry_or_equal" : "first",
          firstPassScore,
          retryScore: retryScore.total,
          threshold,
        },
      },
    };
  }

  return {
    ...result,
    metadata: {
      ...(result.metadata || {}),
      preprocessing: {
        applied: true,
        tool: input.tool,
      },
      outputScore: score,
      autoRetry: {
        attempted: false,
        threshold,
      },
    },
  };
}
