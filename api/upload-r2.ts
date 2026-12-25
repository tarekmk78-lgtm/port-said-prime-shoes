import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";

const DEFAULT_R2_PUBLIC_BASE = "https://pub-06f25ec9e1df4de1adb80f17a4b120fb.r2.dev";

function getPublicBaseUrl(): string {
  const raw = process.env.R2_PUBLIC_URL || DEFAULT_R2_PUBLIC_BASE;
  return raw.replace(/\/+$/, "");
}

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("Missing R2 environment variables");
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function resolveExtension(contentType: string): string {
  const normalized = contentType.toLowerCase().split(";")[0].trim();
  if (normalized === "image/jpeg" || normalized === "image/jpg") return "jpg";
  if (normalized === "image/png") return "png";
  if (normalized === "image/webp") return "webp";
  if (normalized === "image/svg+xml") return "svg";
  if (normalized === "image/gif") return "gif";
  const parts = normalized.split("/");
  return (parts[1] || "webp").replace(/[^a-z0-9]/g, "") || "webp";
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "10mb",
    },
  },
};

export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const bucket = process.env.R2_BUCKET_NAME;
    if (!bucket) {
      return res.status(500).json({ error: "Missing R2_BUCKET_NAME" });
    }

    const { base64, contentType = "image/webp", folder = "products" } = req.body || {};
    if (!base64 || typeof base64 !== "string") {
      return res.status(400).json({ error: "Missing file data" });
    }

    const cleanedBase64 = base64.replace(/^data:[^;]+;base64,/, "").trim();
    const buffer = Buffer.from(cleanedBase64, "base64");
    if (!buffer.length) {
      return res.status(400).json({ error: "Invalid file data" });
    }

    const ext = resolveExtension(contentType);
    const safeFolder =
      String(folder || "products")
        .replace(/[^a-zA-Z0-9/_-]/g, "")
        .replace(/^\/+|\/+$/g, "") || "products";

    const key = `${safeFolder}/${crypto.randomUUID()}.${ext}`;
    const publicBase = getPublicBaseUrl();

    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      })
    );

    return res.status(200).json({ key, url: `${publicBase}/${key}` });
  } catch (err: any) {
    res.setHeader("x-r2-err-name", String(err?.name || "Error"));
    res.setHeader(
      "x-r2-err-code",
      String(err?.code || err?.$metadata?.httpStatusCode || "")
    );
    return res.status(500).json({ error: err?.message || "Upload failed" });
  }
}
