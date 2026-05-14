export const TOOL_OPTIONS = [
  "elevation",
  "interior",
  "sketch",
  "enhancement",
] as const;

export type ToolOption = (typeof TOOL_OPTIONS)[number];

export const RESOLUTION_OPTIONS = ["1K", "2K", "4K"] as const;

export const TOOL_LABELS: Record<ToolOption, string> = {
  sketch: "Sketch -> Render",
  elevation: "Elevation / Facade",
  interior: "Interior Enhancement",
  enhancement: "Image-to-Image Refinement",
};
