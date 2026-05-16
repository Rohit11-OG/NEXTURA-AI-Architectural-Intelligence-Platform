"""
Nextura Inference Server
========================
Loads the dvarchMultiPrompt_dvarchExterior.safetensors fine-tuned model
and exposes a FastAPI endpoint for image generation.

Usage:
    python server.py                          # default: GPU if available, else CPU
    DEVICE=cpu python server.py               # force CPU mode
    uvicorn server:app --host 0.0.0.0 --port 8000
"""

import os
import io
import sys
import base64
import logging
from contextlib import asynccontextmanager

# Fix Windows symlink issue with HuggingFace Hub cache
# Must be set BEFORE importing any HF libraries
if sys.platform == "win32":
    os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"
    os.environ["HF_HUB_DISABLE_SYMLINKS"] = "1"

import torch
from PIL import Image, ImageOps
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from diffusers import (
    StableDiffusionImg2ImgPipeline,
    StableDiffusionPipeline,
    DPMSolverMultistepScheduler,
)
from safetensors.torch import load_file

# ── Config ────────────────────────────────────────────────────
MODEL_PATH = os.getenv(
    "MODEL_PATH",
    os.path.join(os.path.dirname(__file__), "..", "dvarchMultiPrompt_dvarchExterior.safetensors"),
)
# Optional LoRA adapter produced by train_lora.py — loaded on top of the base
# checkpoint when set. Empty = base model only.
LORA_PATH = os.getenv("LORA_PATH", "")
LORA_SCALE = float(os.getenv("LORA_SCALE", "1.0"))
DEVICE = os.getenv("DEVICE", "cuda" if torch.cuda.is_available() else "cpu")
DTYPE = torch.float16 if DEVICE == "cuda" else torch.float32
PORT = int(os.getenv("PORT", "8000"))
HOST = os.getenv("HOST", "0.0.0.0")
NUM_INFERENCE_STEPS = int(os.getenv("NUM_INFERENCE_STEPS", "30"))
GUIDANCE_SCALE = float(os.getenv("GUIDANCE_SCALE", "7.5"))

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("nextura-inference")

# ── Global pipeline references ────────────────────────────────
txt2img_pipe = None
img2img_pipe = None


# ── Tool-Specific Prompt Templates ───────────────────────────
TOOL_PROMPTS: dict[str, str] = {
    "elevation": (
        "professional architectural elevation rendering, {prompt}, "
        "photorealistic exterior facade, detailed building elevation, "
        "architectural visualization, high quality, 8k, sharp details"
    ),
    "texture": (
        "seamless PBR material texture, {prompt}, "
        "tileable, high resolution, detailed surface, "
        "physically based rendering texture, 4k quality"
    ),
    "interior": (
        "professional interior design rendering, {prompt}, "
        "photorealistic interior space, detailed furnishing, "
        "architectural interior visualization, high quality lighting, 8k"
    ),
    "upscale": (
        "ultra high resolution, {prompt}, "
        "enhanced detail, sharp, photorealistic, 8k quality"
    ),
    "scanner": (
        "architectural blueprint analysis, {prompt}, "
        "floor plan rendering, technical drawing visualization, "
        "detailed architectural scan"
    ),
    "intelligence": (
        "architectural design analysis, {prompt}, "
        "building assessment, structural evaluation, "
        "detailed architectural review"
    ),
    "verification": (
        "architectural code compliance visualization, {prompt}, "
        "building regulation check, structural integrity analysis, "
        "detailed verification rendering"
    ),
    "multiview": (
        "multi-view architectural rendering, {prompt}, "
        "front view, side view, rear view, top view, "
        "orthographic projection, architectural visualization, 8k"
    ),
    "sketch": (
        "photorealistic architectural render from sketch, {prompt}, "
        "preserve exact structure and perspective, realistic materials, clean edges, "
        "natural lighting, high detail"
    ),
    "enhancement": (
        "enhanced architectural image, {prompt}, "
        "improved lighting, sharper details, color correction, "
        "professional photography quality, HDR, 8k"
    ),
}

DEFAULT_PROMPT_TEMPLATE = (
    "professional architectural rendering, {prompt}, "
    "photorealistic, high quality, 8k, sharp details"
)


def build_prompt(tool: str, user_prompt: str | None, options: dict | None) -> str:
    """Build the final prompt from tool template + user input + options."""
    template = TOOL_PROMPTS.get(tool, DEFAULT_PROMPT_TEMPLATE)

    # Build context from options
    option_parts: list[str] = []
    if options:
        for key, value in options.items():
            if value and str(value).lower() not in ("none", "default"):
                option_parts.append(f"{key}: {value}")

    prompt_text = user_prompt or ""
    if option_parts:
        prompt_text = f"{prompt_text}, {', '.join(option_parts)}" if prompt_text else ", ".join(option_parts)

    return template.format(prompt=prompt_text or "architectural design")


NEGATIVE_PROMPT = (
    "blurry, low quality, deformed, distorted, ugly, bad anatomy, "
    "watermark, text, logo, signature, out of frame, cropped, "
    "worst quality, low resolution, artifacts, noise"
)

# Tool-specific negative prompt additions
TOOL_NEGATIVE_EXTRAS: dict[str, str] = {
    "sketch": (
        ", sketch lines, pencil marks, hand-drawn lines, wireframe, "
        "line art, uncolored, monochrome, black and white, grayscale, "
        "unfinished, rough draft, blueprint lines, construction lines"
    ),
    "enhancement": ", overexposed, oversaturated, color banding",
}


def get_negative_prompt(tool: str) -> str:
    """Get the full negative prompt including tool-specific additions."""
    return NEGATIVE_PROMPT + TOOL_NEGATIVE_EXTRAS.get(tool, "")


# ── Model Loading ─────────────────────────────────────────────
def load_model():
    """Load the fine-tuned safetensors model into diffusers pipelines."""
    global txt2img_pipe, img2img_pipe

    logger.info(f"Loading model from {MODEL_PATH} on {DEVICE} ({DTYPE})")

    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError(
            f"Model not found at {MODEL_PATH}. "
            "Set MODEL_PATH env var or place the .safetensors file in the project root."
        )

    # Load as a Stable Diffusion 1.5 pipeline with custom weights
    # The dvarchMultiPrompt model is a fine-tuned SD 1.5 checkpoint
    txt2img_pipe = StableDiffusionPipeline.from_single_file(
        MODEL_PATH,
        torch_dtype=DTYPE,
        use_safetensors=True,
        load_safety_checker=False,
    )

    # Use DPM++ 2M Karras scheduler for better quality
    txt2img_pipe.scheduler = DPMSolverMultistepScheduler.from_config(
        txt2img_pipe.scheduler.config,
        use_karras_sigmas=True,
        algorithm_type="dpmsolver++",
    )

    # Load optional LoRA adapter on top of the base checkpoint.
    if LORA_PATH:
        if not os.path.exists(LORA_PATH):
            raise FileNotFoundError(f"LORA_PATH set but file not found: {LORA_PATH}")
        logger.info(f"Loading LoRA adapter from {LORA_PATH} (scale={LORA_SCALE})")
        txt2img_pipe.load_lora_weights(LORA_PATH)
        txt2img_pipe.fuse_lora(lora_scale=LORA_SCALE)
        txt2img_pipe.unload_lora_weights()

    # Create img2img pipeline sharing the same model components.
    # Built before any device placement / offload so both pipelines share the
    # same module instances and offload hooks stay consistent.
    img2img_pipe = StableDiffusionImg2ImgPipeline(
        vae=txt2img_pipe.vae,
        text_encoder=txt2img_pipe.text_encoder,
        tokenizer=txt2img_pipe.tokenizer,
        unet=txt2img_pipe.unet,
        scheduler=txt2img_pipe.scheduler,
        safety_checker=None,
        feature_extractor=None,
        requires_safety_checker=False,
    )

    if DEVICE == "cuda":
        for pipe in (txt2img_pipe, img2img_pipe):
            try:
                pipe.enable_xformers_memory_efficient_attention()
            except Exception:
                logger.info("xformers not available, using default attention")
            # Slicing trades a little speed for a large VRAM drop — needed to
            # fit comfortably on low-VRAM GPUs (e.g. 6 GB laptop cards).
            pipe.enable_attention_slicing()
            pipe.enable_vae_slicing()
        # cpu_offload manages device placement itself — do NOT call .to(DEVICE)
        # afterwards, that breaks the offload hooks.
        txt2img_pipe.enable_model_cpu_offload()
        img2img_pipe.enable_model_cpu_offload()
    else:
        txt2img_pipe = txt2img_pipe.to(DEVICE)
        img2img_pipe = img2img_pipe.to(DEVICE)

    logger.info("Model loaded successfully!")


# ── FastAPI App ───────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    """Load model on startup."""
    load_model()
    yield
    # Cleanup on shutdown
    global txt2img_pipe, img2img_pipe
    del txt2img_pipe, img2img_pipe
    if DEVICE == "cuda":
        torch.cuda.empty_cache()


app = FastAPI(
    title="Nextura Inference Server",
    description="Fine-tuned architectural AI model inference",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)


# ── Request / Response Models ─────────────────────────────────
class GenerateRequest(BaseModel):
    tool: str = Field(..., description="Tool name: elevation, texture, interior, etc.")
    prompt: str | None = Field(None, description="User prompt text")
    input_image: str | None = Field(None, description="Base64-encoded input image (with or without data URL prefix)")
    options: dict | None = Field(None, description="Tool-specific options")
    strength: float = Field(0.75, ge=0.0, le=1.0, description="img2img denoising strength")
    num_steps: int | None = Field(None, ge=1, le=100, description="Number of inference steps")
    guidance_scale: float | None = Field(None, ge=1.0, le=20.0, description="Guidance scale")
    width: int = Field(768, ge=256, le=2048, description="Output width")
    height: int = Field(768, ge=256, le=2048, description="Output height")


class GenerateResponse(BaseModel):
    image_url: str = Field(..., description="Base64 data URL of the generated image")
    metadata: dict = Field(default_factory=dict)


# ── Helper Functions ──────────────────────────────────────────
def decode_base64_image(data: str) -> Image.Image:
    """Decode a base64 string (with or without data URL prefix) to PIL Image."""
    # Strip data URL prefix if present
    if "," in data and data.startswith("data:"):
        data = data.split(",", 1)[1]
    image_bytes = base64.b64decode(data)
    return Image.open(io.BytesIO(image_bytes)).convert("RGB")


def encode_image_to_data_url(image: Image.Image, format: str = "PNG") -> str:
    """Encode a PIL Image to a base64 data URL string."""
    buffer = io.BytesIO()
    image.save(buffer, format=format, quality=95)
    b64 = base64.b64encode(buffer.getvalue()).decode("utf-8")
    mime = f"image/{format.lower()}"
    return f"data:{mime};base64,{b64}"


# ── Endpoints ─────────────────────────────────────────────────
@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "ok",
        "model_loaded": txt2img_pipe is not None,
        "device": DEVICE,
        "model_path": os.path.basename(MODEL_PATH),
        "lora": os.path.basename(LORA_PATH) if LORA_PATH else None,
    }


@app.post("/generate", response_model=GenerateResponse)
async def generate(req: GenerateRequest):
    """Generate an image using the fine-tuned model."""
    if txt2img_pipe is None:
        raise HTTPException(status_code=503, detail="Model not loaded yet")

    # Build the prompt
    final_prompt = build_prompt(req.tool, req.prompt, req.options)
    steps = req.num_steps or NUM_INFERENCE_STEPS
    scale = req.guidance_scale or GUIDANCE_SCALE

    logger.info(f"Generating: tool={req.tool}, steps={steps}, guidance={scale}, strength={req.strength}")
    logger.info(f"Prompt: {final_prompt[:200]}...")
    neg_prompt = get_negative_prompt(req.tool)

    try:
        if req.input_image:
            # ── img2img mode: transform the uploaded image ──
            input_img = decode_base64_image(req.input_image)
            # Fit to target dimensions preserving aspect ratio (center-crop to
            # fill) — a plain resize would stretch non-matching aspect ratios.
            input_img = ImageOps.fit(
                input_img, (req.width, req.height), method=Image.LANCZOS
            )

            with torch.inference_mode():
                result = img2img_pipe(
                    prompt=final_prompt,
                    negative_prompt=neg_prompt,
                    image=input_img,
                    strength=req.strength,
                    num_inference_steps=steps,
                    guidance_scale=scale,
                ).images[0]
        else:
            # ── txt2img mode: generate from scratch ──
            with torch.inference_mode():
                result = txt2img_pipe(
                    prompt=final_prompt,
                    negative_prompt=neg_prompt,
                    num_inference_steps=steps,
                    guidance_scale=scale,
                    width=req.width,
                    height=req.height,
                ).images[0]

        # Encode result to base64
        image_url = encode_image_to_data_url(result)

        return GenerateResponse(
            image_url=image_url,
            metadata={
                "tool": req.tool,
                "prompt": final_prompt,
                "steps": steps,
                "guidance_scale": scale,
                "device": DEVICE,
                "model": os.path.basename(MODEL_PATH),
            },
        )

    except torch.cuda.OutOfMemoryError:
        if DEVICE == "cuda":
            torch.cuda.empty_cache()
        raise HTTPException(
            status_code=507,
            detail="GPU out of memory. Try a smaller resolution or restart the server.",
        )
    except Exception as e:
        logger.error(f"Generation failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Generation failed: {str(e)}")


# ── Entry Point ───────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn

    logger.info(f"Starting Nextura Inference Server on {HOST}:{PORT}")
    uvicorn.run(app, host=HOST, port=PORT)
