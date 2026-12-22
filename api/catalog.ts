import { createClient } from "@supabase/supabase-js";

const SITE_URL = "https://port-said-prime-shoes.vercel.app";

function escapeCsv(val: unknown): string {
  const str = String(val ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ");
  return `"${str}"`;
}

export default async function handler(req: any, res: any) {
  const supabaseUrl =
    process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return res
      .status(500)
      .send("Missing Supabase environment variables in Vercel");
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  const { data: products, error } = await supabase
    .from("products")
    .select("*")
    .eq("is_active", true);

  if (error) {
    return res.status(500).send(`Supabase error: ${error.message}`);
  }

  const { data: settings } = await supabase
    .from("settings")
    .select("whatsapp_number")
    .eq("id", "default")
    .single();

  const cleanWa = String(settings?.whatsapp_number ?? "").replace(/\D/g, "");
  const whatsappText = cleanWa ? ` للطلب عبر واتساب: https://wa.me/${cleanWa}` : "";

  const headers = [
    "id",
    "title",
    "description",
    "availability",
    "condition",
    "price",
    "sale_price",
    "link",
    "image_link",
    "brand",
    "google_product_category",
  ];

  const rows = (products ?? []).map((p: any) => {
    const id = p.sku || p.id;
    const title = p.name_ar || p.name || "";
    const baseDesc = p.description_ar || p.description || title;
    const description = `${baseDesc} - توصيل مجاني واسترجاع خلال 14 يومًا.${whatsappText}`;
    const availability = (p.stock_quantity ?? 0) > 0 ? "in stock" : "out of stock";

    const priceNum = Number(p.price ?? 0);
    const compareNum = Number(p.compare_at_price ?? 0);
    const regularPrice = compareNum > priceNum ? `${compareNum} EGP` : `${priceNum} EGP`;
    const salePrice = compareNum > priceNum ? `${priceNum} EGP` : "";

    const link = `${SITE_URL}/product/${p.slug}`;
    const imageLink = Array.isArray(p.images) && p.images.length > 0 ? p.images[0] : "";
    const brand = p.brand || "PORT SAID PRIME SHOES";

    return [
      escapeCsv(id),
      escapeCsv(title),
      escapeCsv(description),
      escapeCsv(availability),
      escapeCsv("new"),
      escapeCsv(regularPrice),
      escapeCsv(salePrice),
      escapeCsv(link),
      escapeCsv(imageLink),
      escapeCsv(brand),
      escapeCsv("187"),
    ].join(",");
  });

  const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(csv);
}
