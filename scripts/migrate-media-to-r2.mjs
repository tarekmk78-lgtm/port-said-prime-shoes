import { createClient } from '@supabase/supabase-js';
import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import path from 'node:path';
import crypto from 'node:crypto';

const DRY_RUN = true;
const R2_PUBLIC_BASE_URL = 'https://pub-06f25ec9e1df4de1adb80f17a4b120fb.r2.dev';
const SUPABASE_STORAGE_PREFIX = 'https://zxdghtdpbztdcsuioric.supabase.co/storage/v1/object/public/';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

function inferContentType(fileName, headerType) {
  if (headerType && (headerType.startsWith('image/') || headerType.startsWith('video/'))) {
    return headerType.split(';')[0];
  }
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/webp';
}

async function objectExists(key) {
  try {
    await r2.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function transferUrl(url, folder) {
  if (!url || url.startsWith(R2_PUBLIC_BASE_URL)) return url;
  if (!url.startsWith(SUPABASE_STORAGE_PREFIX)) return url;

  const parsed = new URL(url);
  const fileName = path.basename(parsed.pathname) || `${crypto.randomUUID()}.webp`;
  const key = `${folder}/${fileName}`;
  const targetUrl = `${R2_PUBLIC_BASE_URL}/${key}`;

  if (DRY_RUN) {
    console.log(`[DRY] ${folder}: ${url} -> ${targetUrl}`);
    return targetUrl;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);

  const buffer = Buffer.from(await res.arrayBuffer());
  const contentType = inferContentType(fileName, res.headers.get('content-type'));

  if (!(await objectExists(key))) {
    await r2.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );
  }

  return targetUrl;
}

async function migrateBrands() {
  const { data, error } = await supabase.from('brands').select('id, logo_url');
  if (error) throw error;

  for (const row of data || []) {
    const nextLogo = await transferUrl(row.logo_url, 'brands');
    if (!DRY_RUN && nextLogo !== row.logo_url) {
      const { error: uErr } = await supabase.from('brands').update({ logo_url: nextLogo }).eq('id', row.id);
      if (uErr) throw uErr;
    }
  }
}

async function migrateCategories() {
  const { data, error } = await supabase.from('categories').select('id, image, image_url');
  if (error) throw error;

  for (const row of data || []) {
    const nextImage = await transferUrl(row.image, 'categories');
    const nextImageUrl = await transferUrl(row.image_url, 'categories');
    if (!DRY_RUN && (nextImage !== row.image || nextImageUrl !== row.image_url)) {
      const { error: uErr } = await supabase
        .from('categories')
        .update({ image: nextImage, image_url: nextImageUrl })
        .eq('id', row.id);
      if (uErr) throw uErr;
    }
  }
}

async function migrateHeroSlides() {
  const { data, error } = await supabase
    .from('hero_slides')
    .select('id, media_url, media_url_ar, media_url_en, video_url');
  if (error) throw error;

  for (const row of data || []) {
    const patch = {
      media_url: await transferUrl(row.media_url, 'hero'),
      media_url_ar: await transferUrl(row.media_url_ar, 'hero'),
      media_url_en: await transferUrl(row.media_url_en, 'hero'),
      video_url: await transferUrl(row.video_url, 'hero'),
    };

    const changed =
      patch.media_url !== row.media_url ||
      patch.media_url_ar !== row.media_url_ar ||
      patch.media_url_en !== row.media_url_en ||
      patch.video_url !== row.video_url;

    if (!DRY_RUN && changed) {
      const { error: uErr } = await supabase.from('hero_slides').update(patch).eq('id', row.id);
      if (uErr) throw uErr;
    }
  }
}

async function run() {
  await migrateBrands();
  await migrateCategories();
  await migrateHeroSlides();
  console.log(`Done (${DRY_RUN ? 'DRY_RUN' : 'APPLIED'}).`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
