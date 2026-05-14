/**
 * Image Upload Abstraction Layer
 *
 * Supports Cloudinary and S3-compatible storage.
 * Falls back to local /public/uploads for development.
 *
 * Set one of:
 *   CLOUDINARY_URL          → Cloudinary (recommended)
 *   S3_BUCKET + S3_REGION   → AWS S3 / R2 / MinIO
 */

// ── Types ────────────────────────────────────────────
export interface UploadResult {
  url: string;
  publicId?: string;
  size?: number;
}

type Provider = "cloudinary" | "s3" | "local";

// ── Config Detection ─────────────────────────────────
const CLOUDINARY_URL = process.env.CLOUDINARY_URL || "";
const S3_BUCKET = process.env.S3_BUCKET || "";
const S3_REGION = process.env.S3_REGION || "us-east-1";
const S3_ACCESS_KEY = process.env.S3_ACCESS_KEY || "";
const S3_SECRET_KEY = process.env.S3_SECRET_KEY || "";
const S3_ENDPOINT = process.env.S3_ENDPOINT || ""; // Custom endpoint for R2/MinIO

function detectProvider(): Provider {
  if (CLOUDINARY_URL) return "cloudinary";
  if (S3_BUCKET && S3_ACCESS_KEY && S3_SECRET_KEY) return "s3";
  return "local";
}

export const uploadProvider = detectProvider();
export const isUploadConfigured = uploadProvider !== "local";

// ── Parse Cloudinary URL ─────────────────────────────
function parseCloudinaryUrl() {
  // Format: cloudinary://API_KEY:API_SECRET@CLOUD_NAME
  const match = CLOUDINARY_URL.match(
    /cloudinary:\/\/(\d+):([^@]+)@(.+)/
  );
  if (!match) throw new Error("Invalid CLOUDINARY_URL format");
  return { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
}

// ── Cloudinary Upload ────────────────────────────────
async function uploadToCloudinary(
  base64Data: string,
  folder: string
): Promise<UploadResult> {
  const { apiKey, cloudName } = parseCloudinaryUrl();
  const timestamp = Math.floor(Date.now() / 1000);

  // Generate signature
  const { apiSecret } = parseCloudinaryUrl();
  const signatureString = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(signatureString);
  const hashBuffer = await crypto.subtle.digest("SHA-1", data);
  const signature = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const formData = new FormData();
  formData.append("file", base64Data.startsWith("data:") ? base64Data : `data:image/png;base64,${base64Data}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);
  formData.append("folder", folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    { method: "POST", body: formData }
  );

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cloudinary upload failed: ${err}`);
  }

  const json = await res.json();
  return {
    url: json.secure_url,
    publicId: json.public_id,
    size: json.bytes,
  };
}

// ── S3 Upload ────────────────────────────────────────
async function uploadToS3(
  base64Data: string,
  folder: string,
  filename: string
): Promise<UploadResult> {
  // Strip data URI prefix
  const raw = base64Data.replace(/^data:image\/\w+;base64,/, "");
  const buffer = Buffer.from(raw, "base64");

  const key = `${folder}/${filename}`;
  const endpoint =
    S3_ENDPOINT || `https://s3.${S3_REGION}.amazonaws.com`;
  const url = `${endpoint}/${S3_BUCKET}/${key}`;

  // Create AWS Signature V4 (simplified — for production use @aws-sdk/client-s3)
  const date = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const dateShort = date.substring(0, 8);

  const headers: Record<string, string> = {
    "Content-Type": "image/png",
    "Content-Length": String(buffer.length),
    "x-amz-date": date,
    "x-amz-content-sha256": "UNSIGNED-PAYLOAD",
    Host: new URL(url).host,
  };

  // For a real implementation, use @aws-sdk/client-s3
  // This is a simplified PUT for S3-compatible services with public buckets
  const res = await fetch(url, {
    method: "PUT",
    headers: {
      ...headers,
      Authorization: `AWS4-HMAC-SHA256 Credential=${S3_ACCESS_KEY}/${dateShort}/${S3_REGION}/s3/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=placeholder`,
    },
    body: buffer,
  });

  if (!res.ok) {
    throw new Error(`S3 upload failed: ${res.status} ${await res.text()}`);
  }

  const publicUrl = S3_ENDPOINT
    ? `${S3_ENDPOINT}/${S3_BUCKET}/${key}`
    : `https://${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com/${key}`;

  return { url: publicUrl, size: buffer.length };
}

// ── Local Fallback (dev only) ───────────────────────
async function uploadLocal(
  base64Data: string,
  folder: string,
  filename: string
): Promise<UploadResult> {
  // In dev, just return the base64 as a data URL
  const dataUrl = base64Data.startsWith("data:")
    ? base64Data
    : `data:image/png;base64,${base64Data}`;

  console.log(
    `[UPLOAD] Local fallback — would save ${folder}/${filename} (${Math.round(dataUrl.length / 1024)}KB)`
  );

  return { url: dataUrl };
}

// ── Main Upload Function ────────────────────────────
export async function uploadImage(
  base64Data: string,
  options: {
    folder?: string;
    filename?: string;
  } = {}
): Promise<UploadResult> {
  const folder = options.folder || "nextura/generations";
  const filename =
    options.filename || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;

  const provider = detectProvider();

  switch (provider) {
    case "cloudinary":
      return uploadToCloudinary(base64Data, folder);
    case "s3":
      return uploadToS3(base64Data, folder, filename);
    default:
      return uploadLocal(base64Data, folder, filename);
  }
}

// ── Delete Image ────────────────────────────────────
export async function deleteImage(publicId: string): Promise<void> {
  const provider = detectProvider();
  if (provider === "cloudinary" && publicId) {
    const { apiKey, apiSecret, cloudName } = parseCloudinaryUrl();
    const timestamp = Math.floor(Date.now() / 1000);
    const signatureString = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const encoder = new TextEncoder();
    const data = encoder.encode(signatureString);
    const hashBuffer = await crypto.subtle.digest("SHA-1", data);
    const signature = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          public_id: publicId,
          api_key: apiKey,
          timestamp,
          signature,
        }),
      }
    );
  }
}
