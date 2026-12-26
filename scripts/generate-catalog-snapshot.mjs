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
  const [productsRes, categoriesRes, bannersRes, heroRes, brandsRes] = await Promise.all([
    supabase
      .from('products')
      .select('*')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(500),
    supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('banners')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('hero_slides')
      .select('*')
      .order('sort_order', { ascending: true }),
    supabase
      .from('brands')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
  ]);

  if (productsRes.error) throw productsRes.error;
  if (categoriesRes.error) throw categoriesRes.error;
  if (bannersRes.error) throw bannersRes.error;

  const snapshot = {
    generatedAt: new Date().toISOString(),
    products: productsRes.data ?? [],
    categories: categoriesRes.data ?? [],
    banners: bannersRes.data ?? [],
    heroSlides: heroRes.data ?? [],
    brands: brandsRes.data ?? [],
  };

  const outPath = path.join(process.cwd(), 'public', 'catalog-snapshot.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(snapshot), 'utf8');
  console.log(
    'Snapshot generated:',
    snapshot.products.length,
    'products,',
    snapshot.categories.length,
    'categories,',
    snapshot.brands.length,
    'brands'
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
