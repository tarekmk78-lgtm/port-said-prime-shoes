import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');
  process.exit(1);
}

const supabase = createClient(url, key);

async function run() {
  const [productsRes, categoriesRes, bannersRes, heroRes] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, price, image_url, brand, category_id, is_active')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('categories').select('id, name, slug, image_url').order('name'),
    supabase.from('banners').select('id, title, image_url, link_url, is_active').eq('is_active', true),
    supabase
      .from('hero_slides')
      .select('id, title, subtitle, image_url, cta_link, sort_order')
      .order('sort_order'),
  ]);

  const snapshot = {
    generatedAt: new Date().toISOString(),
    products: productsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    banners: bannersRes.data ?? [],
    heroSlides: heroRes.data ?? [],
  };

  const outPath = path.join(process.cwd(), 'public', 'catalog-snapshot.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(snapshot), 'utf8');
  console.log('Snapshot generated:', snapshot.products.length, 'products');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
