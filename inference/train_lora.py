"""
Nextura LoRA Trainer
====================
Fine-tunes the dvarchMultiPrompt SD 1.5 checkpoint with a LoRA adapter.
Trains only small low-rank matrices on the UNet attention layers — keeps the
base checkpoint frozen, so VRAM stays low (~8-12 GB) and output is a small
.safetensors LoRA you load at inference time.

Dataset layout:
    inference/dataset/
        img_001.png
        img_001.txt        <- caption for img_001.png
        img_002.png
        img_002.txt
        ...
    (.txt caption optional; falls back to --instance_prompt)

Usage:
    pip install -r requirements.txt -r requirements-train.txt
    python train_lora.py \
        --data_dir dataset \
        --output_dir lora_out \
        --instance_prompt "professional architectural elevation rendering" \
        --rank 16 --steps 1500 --batch_size 1 --lr 1e-4

Output:
    lora_out/nextura_lora.safetensors   <- load via LORA_PATH env in server.py
"""

import argparse
import math
import os
import sys

if sys.platform == "win32":
    os.environ["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1"

import torch
import torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

from diffusers import (
    AutoencoderKL,
    DDPMScheduler,
    StableDiffusionPipeline,
    UNet2DConditionModel,
)
from diffusers.training_utils import cast_training_params
from peft import LoraConfig, get_peft_model_state_dict
from safetensors.torch import save_file

# Same checkpoint server.py serves.
DEFAULT_MODEL = os.path.join(
    os.path.dirname(__file__), "..", "dvarchMultiPrompt_dvarchExterior.safetensors"
)


def parse_args():
    p = argparse.ArgumentParser(description="LoRA fine-tune for Nextura SD 1.5 model")
    p.add_argument("--model_path", default=os.getenv("MODEL_PATH", DEFAULT_MODEL))
    p.add_argument("--data_dir", default="dataset", help="Folder of images (+ optional .txt captions)")
    p.add_argument("--output_dir", default="lora_out")
    p.add_argument("--instance_prompt", default="architectural rendering",
                   help="Fallback caption when an image has no .txt file")
    p.add_argument("--resolution", type=int, default=512)
    p.add_argument("--rank", type=int, default=16, help="LoRA rank — higher = more capacity")
    p.add_argument("--steps", type=int, default=1500)
    p.add_argument("--batch_size", type=int, default=1)
    p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--save_every", type=int, default=500)
    p.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    return p.parse_args()


IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}


class ImageCaptionDataset(Dataset):
    """Loads image + caption pairs from a flat folder."""

    def __init__(self, data_dir, tokenizer, resolution, fallback_prompt):
        self.tokenizer = tokenizer
        self.fallback = fallback_prompt
        self.files = sorted(
            os.path.join(data_dir, f)
            for f in os.listdir(data_dir)
            if os.path.splitext(f)[1].lower() in IMAGE_EXT
        )
        if not self.files:
            raise FileNotFoundError(f"No images found in {data_dir}")
        self.tf = transforms.Compose([
            transforms.Resize(resolution, interpolation=transforms.InterpolationMode.BILINEAR),
            transforms.CenterCrop(resolution),
            transforms.ToTensor(),
            transforms.Normalize([0.5], [0.5]),  # -> [-1, 1]
        ])

    def __len__(self):
        return len(self.files)

    def __getitem__(self, i):
        path = self.files[i]
        image = self.tf(Image.open(path).convert("RGB"))
        cap_path = os.path.splitext(path)[0] + ".txt"
        caption = self.fallback
        if os.path.exists(cap_path):
            with open(cap_path, encoding="utf-8") as fh:
                caption = fh.read().strip() or self.fallback
        ids = self.tokenizer(
            caption,
            padding="max_length",
            truncation=True,
            max_length=self.tokenizer.model_max_length,
            return_tensors="pt",
        ).input_ids[0]
        return {"pixel_values": image, "input_ids": ids}


def main():
    args = parse_args()
    torch.manual_seed(args.seed)
    os.makedirs(args.output_dir, exist_ok=True)

    if not os.path.exists(args.model_path):
        sys.exit(f"Model checkpoint not found: {args.model_path}")

    dtype = torch.float16 if args.device == "cuda" else torch.float32
    print(f"Loading base checkpoint: {args.model_path}")

    # Pull components out of the single-file checkpoint (same one server.py uses).
    pipe = StableDiffusionPipeline.from_single_file(
        args.model_path, torch_dtype=torch.float32, load_safety_checker=False
    )
    tokenizer = pipe.tokenizer
    text_encoder: torch.nn.Module = pipe.text_encoder
    vae: AutoencoderKL = pipe.vae
    unet: UNet2DConditionModel = pipe.unet
    noise_scheduler = DDPMScheduler.from_config(pipe.scheduler.config)
    del pipe

    # Freeze everything — LoRA trains only the injected adapters.
    vae.requires_grad_(False)
    text_encoder.requires_grad_(False)
    unet.requires_grad_(False)

    lora_config = LoraConfig(
        r=args.rank,
        lora_alpha=args.rank,
        init_lora_weights="gaussian",
        target_modules=["to_k", "to_q", "to_v", "to_out.0"],
    )
    unet.add_adapter(lora_config)

    # Frozen weights run in fp16 on GPU; LoRA params stay fp32 for stable grads.
    weight_dtype = dtype
    vae.to(args.device, dtype=weight_dtype)
    text_encoder.to(args.device, dtype=weight_dtype)
    unet.to(args.device, dtype=weight_dtype)
    if args.device == "cuda":
        cast_training_params(unet, dtype=torch.float32)

    lora_params = [p for p in unet.parameters() if p.requires_grad]
    n_params = sum(p.numel() for p in lora_params)
    print(f"LoRA trainable params: {n_params:,}")

    optimizer = torch.optim.AdamW(lora_params, lr=args.lr)

    dataset = ImageCaptionDataset(args.data_dir, tokenizer, args.resolution, args.instance_prompt)
    loader = DataLoader(dataset, batch_size=args.batch_size, shuffle=True, drop_last=True)
    print(f"Dataset: {len(dataset)} images, {args.steps} steps")

    def save_lora(tag):
        state = get_peft_model_state_dict(unet)
        # Keys -> diffusers/webui-compatible "unet." prefix.
        state = {f"unet.{k}": v.to(torch.float16).contiguous() for k, v in state.items()}
        out = os.path.join(args.output_dir, f"nextura_lora{tag}.safetensors")
        save_file(state, out)
        print(f"  saved {out}")

    unet.train()
    step = 0
    while step < args.steps:
        for batch in loader:
            if step >= args.steps:
                break
            pixel_values = batch["pixel_values"].to(args.device, dtype=weight_dtype)
            input_ids = batch["input_ids"].to(args.device)

            with torch.no_grad():
                latents = vae.encode(pixel_values).latent_dist.sample()
                latents = latents * vae.config.scaling_factor
                encoder_hidden_states = text_encoder(input_ids)[0]

            noise = torch.randn_like(latents)
            bsz = latents.shape[0]
            timesteps = torch.randint(
                0, noise_scheduler.config.num_train_timesteps, (bsz,), device=latents.device
            ).long()
            noisy = noise_scheduler.add_noise(latents, noise, timesteps)

            model_pred = unet(noisy, timesteps, encoder_hidden_states).sample

            if noise_scheduler.config.prediction_type == "v_prediction":
                target = noise_scheduler.get_velocity(latents, noise, timesteps)
            else:
                target = noise

            loss = F.mse_loss(model_pred.float(), target.float(), reduction="mean")
            loss.backward()
            torch.nn.utils.clip_grad_norm_(lora_params, 1.0)
            optimizer.step()
            optimizer.zero_grad()

            step += 1
            if step % 25 == 0 or step == 1:
                print(f"step {step}/{args.steps}  loss={loss.item():.4f}")
            if step % args.save_every == 0 and step < args.steps:
                save_lora(f"_step{step}")

    save_lora("")
    print(f"Done. Load it with:  LORA_PATH={args.output_dir}/nextura_lora.safetensors python server.py")


if __name__ == "__main__":
    main()
