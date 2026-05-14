# ── Nextura Inference Server ──────────────────────────
# Runs the fine-tuned dvarchMultiPrompt model via FastAPI
#
# Build:  docker build -t nextura-inference ./inference
# Run:    docker run --gpus all -p 8000:8000 -v ./dvarchMultiPrompt_dvarchExterior.safetensors:/app/model.safetensors nextura-inference

FROM nvidia/cuda:12.4.1-runtime-ubuntu22.04

# System deps
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv \
    libgl1-mesa-glx libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps
COPY requirements.txt .
RUN pip3 install --no-cache-dir -r requirements.txt

# Copy server code
COPY server.py .

# Model is mounted as a volume at runtime
ENV MODEL_PATH=/app/model.safetensors
ENV DEVICE=cuda
ENV HOST=0.0.0.0
ENV PORT=8000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=120s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')" || exit 1

CMD ["python3", "server.py"]
