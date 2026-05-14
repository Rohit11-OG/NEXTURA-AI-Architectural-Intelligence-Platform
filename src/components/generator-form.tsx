"use client";

import { useMemo, useState } from "react";
import { TOOL_OPTIONS, TOOL_LABELS, RESOLUTION_OPTIONS, type ToolOption } from "@/lib/tools";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type ApiResult = {
  success: boolean;
  result: {
    imageUrl: string;
    metadata?: Record<string, unknown>;
  };
  error?: string;
};

export function GeneratorForm() {
  const [tool, setTool] = useState<ToolOption>("sketch");
  const [resolution, setResolution] = useState<(typeof RESOLUTION_OPTIONS)[number]>("2K");
  const [quality, setQuality] = useState<"fast" | "best">("best");
  const [prompt, setPrompt] = useState("");
  const [imageData, setImageData] = useState<string>("");
  const [fileName, setFileName] = useState("");
  const [resultImage, setResultImage] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");
  const [stageStatus, setStageStatus] = useState("");
  const [providerBadge, setProviderBadge] = useState("");
  const [pipelineBadge, setPipelineBadge] = useState("");

  const canSubmit = useMemo(() => imageData.length > 0 && status !== "loading", [imageData, status]);

  const onFileChange = async (file: File | null) => {
    if (!file) {
      setImageData("");
      setFileName("");
      return;
    }

    const data = await fileToDataUrl(file);
    setImageData(data);
    setFileName(file.name);
  };

  const onSubmit = async () => {
    setStatus("loading");
    setError("");
    setResultImage("");
    setProviderBadge("");
    setPipelineBadge("");
    setStageStatus(
      quality === "best"
        ? "Stage: Local generation -> FLUX refine -> fallback checks"
        : "Stage: Fast generation pipeline"
    );

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tool,
          inputImage: imageData,
          options: { resolution, quality },
          prompt: prompt || undefined,
        }),
      });

      const data = (await res.json()) as ApiResult;

      if (!res.ok || !data.success) {
        setStatus("error");
        setError(data.error ?? "Generation failed");
        return;
      }

      setResultImage(data.result.imageUrl);
      const meta = data.result.metadata ?? {};
      const provider =
        typeof meta.provider === "string"
          ? meta.provider
          : typeof meta.refine === "object" &&
              meta.refine &&
              typeof (meta.refine as Record<string, unknown>).provider === "string"
            ? String((meta.refine as Record<string, unknown>).provider)
            : "unknown";
      setProviderBadge(provider);
      if (typeof meta.pipeline === "string") {
        setPipelineBadge(meta.pipeline);
      } else if (Array.isArray(meta.stages)) {
        setPipelineBadge(meta.stages.map(String).join(" -> "));
      } else {
        setPipelineBadge("single-stage");
      }
      setStageStatus("Stage: Completed");
      setStatus("idle");
    } catch {
      setStatus("error");
      setError("Network error while calling /api/generate");
      setStageStatus("Stage: Failed");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="border-white/10 bg-black/70">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl">Generate</CardTitle>
            <span className="rounded border border-white/20 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/65">
              Form
            </span>
          </div>
          <CardDescription className="text-[var(--muted-foreground)]">
            Upload an image and tune output settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="tool">Tool</Label>
            <Select
              id="tool"
              value={tool}
              onChange={(event) => setTool(event.target.value as ToolOption)}
              className="border-white/15 bg-black"
            >
              {TOOL_OPTIONS.map((name) => (
                <option key={name} value={name}>
                  {TOOL_LABELS[name]}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="resolution">Resolution</Label>
            <Select
              id="resolution"
              value={resolution}
              onChange={(event) =>
                setResolution(event.target.value as (typeof RESOLUTION_OPTIONS)[number])
              }
              className="border-white/15 bg-black"
            >
              {RESOLUTION_OPTIONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Quality mode</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={quality === "fast" ? "default" : "outline"}
                className="h-9"
                onClick={() => setQuality("fast")}
              >
                Fast
              </Button>
              <Button
                type="button"
                variant={quality === "best" ? "default" : "outline"}
                className="h-9"
                onClick={() => setQuality("best")}
              >
                Best
              </Button>
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {quality === "best"
                ? "Best runs full hybrid path for quality."
                : "Fast lowers inference effort for quicker results."}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="image">Input image</Label>
            <div className="rounded-[var(--radius)] border border-dashed border-white/20 bg-black p-4">
              <Input
                id="image"
                type="file"
                accept="image/*"
                onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
                className="border-white/15 bg-black"
              />
            </div>
            {fileName ? (
              <p className="text-xs text-[var(--muted-foreground)]">Selected: {fileName}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="prompt">Prompt (optional)</Label>
            <Textarea
              id="prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Add optional generation instructions..."
              className="border-white/15 bg-black"
            />
          </div>

          {error ? <p className="text-sm text-red-400">{error}</p> : null}
          {stageStatus ? (
            <p className="text-xs text-[var(--muted-foreground)]">{stageStatus}</p>
          ) : null}

          <Button
            onClick={onSubmit}
            disabled={!canSubmit}
            className="w-full border border-white/10 bg-white text-black hover:opacity-95"
          >
            {status === "loading" ? "Generating..." : "Generate Image"}
          </Button>
        </CardContent>
      </Card>

      <Card className="border-white/10 bg-black/70">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-xl">Result</CardTitle>
            <span className="rounded border border-white/20 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/65">
              Output
            </span>
          </div>
          <CardDescription className="text-[var(--muted-foreground)]">
            Preview and download your generated output.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {providerBadge ? (
              <span className="rounded border border-white/20 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/70">
                Provider: {providerBadge}
              </span>
            ) : null}
            {pipelineBadge ? (
              <span className="rounded border border-white/20 px-2 py-1 text-[10px] uppercase tracking-[0.16em] text-white/70">
                Pipeline: {pipelineBadge}
              </span>
            ) : null}
          </div>
          <div className="rounded-[var(--radius)] border border-dashed border-white/20 bg-black p-4">
            {resultImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resultImage}
                alt="Generated output"
                className="h-auto max-h-[480px] w-full rounded-md object-contain"
              />
            ) : (
              <p className="text-sm text-[var(--muted-foreground)]">
                No result yet. Generate an image to preview it here.
              </p>
            )}
          </div>
          <Button
            variant="outline"
            className="w-full border-white/20 bg-black text-white hover:bg-white/10"
            disabled={!resultImage}
            onClick={() => {
              if (!resultImage) return;
              const link = document.createElement("a");
              link.href = resultImage;
              link.download = `nextura-${tool}-${Date.now()}.png`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
            }}
          >
            Download
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

async function fileToDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}
