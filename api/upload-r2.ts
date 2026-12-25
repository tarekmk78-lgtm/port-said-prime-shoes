import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";

const R2_PUBLIC_BASE = "https://pub-06f25ec9e1df4de1adb80f17a4b120fb.r2.dev";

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
    if (!base64) {
      return res.status(400).json({ error: "Missing file data" });
    }

    const buffer = Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ""), "base64");
    const ext = contentType.includes("webp") ? "webp" : contentType.split("/")[1] || "webp";
    const safeFolder = String(folder || "products").replace(/[^a-zA-Z0-9/_-]/g, "");
    const key = `${safeFolder}/${crypto.randomUUID()}.${ext}`;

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

    return res.status(200).json({ key, url: `${R2_PUBLIC_BASE}/${key}` });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Upload failed" });
  }
}
