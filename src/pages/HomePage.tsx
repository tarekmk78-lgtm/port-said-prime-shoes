import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useI18n } from '../lib/i18n';
import { HeroSection } from '../components/home/HeroSection';
import { Category, Banner, Product } from '../types';
import { ArrowRight, Truck, ShieldCheck, Award, Sparkles, CreditCard, Factory, Gem, Heart } from 'lucide-react';

interface CatalogSnapshot {
  generatedAt?: string;
  products?: Product[];
  categories?: Category[];
  banners?: Banner[];
  brands?: any[];
}

export function HomePage() {
  const { language } = useI18n();
  const [categories, setCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [brands, setBrands] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    function applyData(payload: {
      categories?: Category[];
      banners?: Banner[];
      products?: Product[];
      brands?: any[];
    }) {
      if (!active) return;

      const activeCategories = (payload.categories || [])
        .filter((c: any) => c.is_active !== false)
        .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
        .slice(0, 6);

      const activeBanners = (payload.banners || [])
        .filter((b: any) => b.is_active !== false)
        .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999));

      const freshProducts = (payload.products || [])
        .filter((p: any) => p.is_active !== false && p.is_new === true)
        .sort(
          (a: any, b: any) =>
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        )
        .slice(0, 10);

      const activeBrands = (payload.brands || [])
        .filter((br: any) => br.is_active !== false)
        .sort((a: any, b: any) => (a.sort_order ?? 999) - (b.sort_order ?? 999));

      setCategories(activeCategories);
      setBanners(activeBanners);
      setNewArrivals(freshProducts);
      setBrands(activeBrands);
    }

    async function fetchFromSupabaseFallback() {
      const [categoriesRes, bannersRes, newArrivalsRes, brandsRes] = await Promise.all([
        supabase
          .from('categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .limit(6),
        supabase
          .from('banners')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
        supabase
          .from('products')
          .select('*')
          .eq('is_active', true)
          .eq('is_new', true)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('brands')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true }),
      ]);

      applyData({
        categories: categoriesRes.data || [],
        banners: bannersRes.data || [],
        products: newArrivalsRes.data || [],
        brands: brandsRes.data || [],
      });
    }

    async function fetchData() {
      try {
        const res = await fetch('/catalog-snapshot.json', { cache: 'default' });
        if (!res.ok) {
          await fetchFromSupabaseFallback();
          return;
        }

        const snapshot: CatalogSnapshot = await res.json();
        const hasSnapshotItems =
          (snapshot.products && snapshot.products.length > 0) ||
          (snapshot.categories && snapshot.categories.length > 0) ||
          (snapshot.banners && snapshot.banners.length > 0);

        if (!hasSnapshotItems) {
          await fetchFromSupabaseFallback();
          return;
        }

        applyData(snapshot);
      } catch (error) {
        console.error('Snapshot fetch failed, falling back to Supabase:', error);
        try {
          await fetchFromSupabaseFallback();
        } catch (fallbackError) {
          console.error('Error fetching data:', fallbackError);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchData();
    return () => {
      active = false;
    };
  }, []);

  // بيانات الشريط المتحرك
  const features = [
    { icon: CreditCard, text_ar: 'دفع آمن وسهل', text_en: 'Secure & Easy Payment' },
    { icon: ShieldCheck, text_ar: 'ضمان استرجاع 14 يوم', text_en: '14-Day Return Guarantee' },
    { icon: Truck, text_ar: 'شحن مجاني عند شراء أكثر من حذاء', text_en: 'Free Shipping on 2+ Shoes' },
    { icon: Factory, text_ar: 'صناعة فيتنامي عالية الجودة', text_en: 'High-Quality Vietnamese Craftsmanship' },
    { icon: Gem, text_ar: 'جلد طبيعي 100%', text_en: '100% Genuine Leather' },
  ];

  return (
    <div className="min-h-screen bg-white">
      {/* 1. Hero Section */}
      <HeroSection />

      {/* 2. الشريط المتحرك (Marquee) */}
      <div className="bg-black text-white py-4 overflow-hidden">
        <div className="flex animate-marquee whitespace-nowrap">
          {[...features, ...features].map((feature, index) => {
            const Icon = feature.icon;
            return (
              <div key={index} className="flex items-center gap-3 mx-8 shrink-0">
                <Icon className="w-5 h-5 text-amber-500" />
                <span className="text-sm font-medium">
                  {language === 'ar' ? feature.text_ar : feature.text_en}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. تسوق حسب الفئة (6 فئات في سطر واحد) */}
      <section className="py-12 md:py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="text-center mb-8 md:mb-12">
            <div className="inline-flex items-center gap-2 text-amber-600 font-semibold text-sm mb-3">
              <Sparkles className="w-4 h-4" />
              {language === 'ar' ? 'تشكيلة مميزة' : 'Premium Collection'}
            </div>
            <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
              {language === 'ar' ? 'تسوق حسب الفئة' : 'Shop by Category'}
            </h2>
            <p className="text-gray-600 max-w-2xl mx-auto text-sm md:text-base">
              {language === 'ar'
                ? 'اكتشف مجموعتنا الواسعة من الأحذية العالمية المستوردة'
                : 'Discover our wide range of imported premium footwear'}
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="animate-pulse bg-gray-200 rounded-xl h-48 md:h-56"></div>
              ))}
            </div>
          ) : categories.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
              {categories.map((category) => {
                const categoryName = language === 'ar' ? category.name_ar : category.name;
                const categoryDescription =
                  language === 'ar' ? category.description_ar || '' : category.description || '';

                return (
                  <Link
                    key={category.id}
                    to={`/shop?category=${category.slug || category.id}`}
                    className="group relative overflow-hidden rounded-xl shadow-sm hover:shadow-xl transition-all duration-500 h-48 md:h-56 lg:h-64"
                  >
                    {category.image_url ? (
                      <img
                        src={category.image_url}
                        alt={categoryName}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                        <span className="text-gray-500 text-sm md:text-base font-medium">
                          {categoryName}
                        </span>
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-90 group-hover:opacity-100 transition-opacity" />

                    <div className="absolute bottom-0 left-0 right-0 p-3 md:p-4 text-white">
                      <h3 className="text-sm md:text-base lg:text-lg font-bold mb-1 leading-tight">
                        {categoryName}
                      </h3>
                      {categoryDescription && (
                        <p className="text-white/80 text-xs md:text-sm mb-2 line-clamp-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                          {categoryDescription}
                        </p>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs md:text-sm font-semibold text-amber-400 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        {language === 'ar' ? 'تسوق' : 'Shop'}
                        <ArrowRight className="w-3 h-3 md:w-4 md:h-4 rtl:rotate-180" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              {language === 'ar' ? 'لا توجد فئات متاحة حالياً' : 'No categories available'}
            </div>
          )}

          <div className="text-center mt-8 md:mt-12">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 md:px-8 py-3 md:py-4 bg-black text-white rounded-full font-semibold hover:bg-gray-800 transition-colors shadow-lg hover:shadow-xl text-sm md:text-base"
            >
              {language === 'ar' ? 'عرض جميع المنتجات' : 'View All Products'}
              <ArrowRight className="w-4 h-4 md:w-5 md:h-5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </section>

      {/* 4. وصل حديثاً (10 منتجات - صفين × 5 أعمدة) */}
      <section className="py-12 md:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="text-center mb-8 md:mb-12">
            <div className="inline-flex items-center gap-2 text-amber-600 font-semibold text-sm mb-3">
              <Sparkles className="w-4 h-4" />
              {language === 'ar' ? 'الأحدث' : 'Latest'}
            </div>
            <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
              {language === 'ar' ? 'وصل حديثاً' : 'New Arrivals'}
            </h2>
            <p className="text-gray-600 max-w-2xl mx-auto text-sm md:text-base">
              {language === 'ar'
                ? 'اكتشف أحدث تشكيلاتنا من الأحذية الفاخرة'
                : 'Discover our latest collection of premium footwear'}
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
              {[...Array(10)].map((_, i) => (
                <div key={i} className="animate-pulse bg-gray-200 rounded-xl h-64 md:h-72"></div>
              ))}
            </div>
          ) : newArrivals.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 md:gap-4">
              {newArrivals.map((product) => {
                const productName = language === 'ar' ? product.name_ar : product.name;
                const productPrice = product.price || 0;

                const oldPrice = product.compare_at_price || null;
                const hasDiscount = oldPrice && oldPrice > productPrice;
                const discountPercent = hasDiscount
                  ? Math.round(((oldPrice - productPrice) / oldPrice) * 100)
                  : null;

                const badge = product.is_new
                  ? language === 'ar'
                    ? 'جديد'
                    : 'New'
                  : discountPercent
                    ? `-${discountPercent}%`
                    : null;

                return (
                  <Link
                    key={product.id}
                    to={`/product/${product.slug || product.id}`}
                    className="group bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 border border-gray-100"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden bg-gray-100">
                      {product.images && product.images[0] ? (
                        <img
                          src={product.images[0]}
                          alt={productName}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full bg-gray-200 flex items-center justify-center">
                          <span className="text-gray-400 text-xs">No Image</span>
                        </div>
                      )}

                      {badge && (
                        <span
                          className={`absolute top-2 right-2 text-white text-[10px] px-2 py-1 rounded-full font-semibold ${
                            badge.includes('%') ? 'bg-red-500' : 'bg-amber-500'
                          }`}
                        >
                          {badge}
                        </span>
                      )}

                      <button
                        type="button"
                        className="absolute top-2 left-2 p-1.5 bg-white rounded-full shadow-md opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-50"
                      >
                        <Heart className="w-3.5 h-3.5 text-gray-600" />
                      </button>
                    </div>

                    <div className="p-2.5 md:p-3">
                      <h3 className="font-medium text-gray-900 text-xs md:text-sm mb-1.5 line-clamp-2 leading-tight min-h-[2rem]">
                        {productName}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm md:text-base font-bold text-amber-600">
                          {productPrice.toLocaleString()} {language === 'ar' ? 'ج.م' : 'EGP'}
                        </span>
                        {oldPrice && (
                          <span className="text-[10px] md:text-xs text-gray-400 line-through">
                            {oldPrice.toLocaleString()}
                          </span>
                        )}
                      </div>
                      {product.rating && (
                        <div className="flex items-center gap-1 mt-1">
                          <span className="text-xs text-amber-500">★</span>
                          <span className="text-[10px] md:text-xs text-gray-600">
                            {product.rating} ({product.reviews_count || 0})
                          </span>
                        </div>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              {language === 'ar' ? 'لا توجد منتجات جديدة حالياً' : 'No new products available'}
            </div>
          )}

          {/* ✅ تم تعديل الرابط هنا ليوجه إلى المنتجات الجديدة فقط */}
          <div className="text-center mt-8 md:mt-12">
            <Link
              to="/shop?filter=new"
              className="inline-flex items-center gap-2 px-6 md:px-8 py-3 md:py-4 bg-black text-white rounded-full font-semibold hover:bg-gray-800 transition-colors shadow-lg hover:shadow-xl text-sm md:text-base"
            >
              {language === 'ar' ? 'عرض الكل' : 'View All'}
              <ArrowRight className="w-4 h-4 md:w-5 md:h-5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </section>

      {/* ✅ 5. Banners Section */}
      {banners.length > 0 && (
        <section className="py-12 md:py-16 bg-white">
          <div className="max-w-7xl mx-auto px-4 md:px-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {banners.map((banner) => {
                const bannerTitle = language === 'ar' ? banner.title_ar : banner.title;
                const bannerSubtitle =
                  language === 'ar' ? banner.subtitle_ar || '' : banner.subtitle || '';
                const buttonText =
                  language === 'ar'
                    ? banner.button_text_ar || 'اكتشف المزيد'
                    : banner.button_text || 'Discover More';

                // ✅ تحديد الرابط الذكي بناءً على نوع البانر أو عنوانه
                let bannerLink = '/shop';
                if (banner.link_url) {
                  bannerLink = banner.link_url;
                } else if (
                  banner.position === 'sale' ||
                  banner.title_ar?.includes('خصم') ||
                  banner.title?.toLowerCase().includes('sale')
                ) {
                  bannerLink = '/shop?filter=sale';
                } else if (
                  banner.position === 'new' ||
                  banner.title_ar?.includes('جديد') ||
                  banner.title?.toLowerCase().includes('new')
                ) {
                  bannerLink = '/shop?filter=new';
                }

                return (
                  <Link
                    key={banner.id}
                    to={bannerLink}
                    className="relative overflow-hidden rounded-2xl shadow-sm group h-72 md:h-80"
                  >
                    <img
                      src={banner.image_url}
                      alt={bannerTitle}
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                    <div className="absolute inset-0 flex flex-col justify-end p-6 md:p-8">
                      {banner.position === 'sale' && (
                        <span className="absolute top-4 right-4 px-3 py-1 bg-amber-500 text-black text-xs font-bold rounded-full uppercase tracking-wider">
                          {language === 'ar' ? 'عرض خاص' : 'Special Offer'}
                        </span>
                      )}
                      <h3 className="font-display text-2xl md:text-3xl font-bold text-white mb-2">
                        {bannerTitle}
                      </h3>
                      {bannerSubtitle && (
                        <p className="text-white/80 text-sm mb-4 line-clamp-2">
                          {bannerSubtitle}
                        </p>
                      )}
                      <span className="inline-flex items-center gap-2 text-white font-semibold text-sm border-b border-white/50 pb-1 w-fit group-hover:border-amber-500 group-hover:text-amber-500 transition-colors">
                        {buttonText}
                        <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ✅ 6. تسوق حسب الماركة */}
      <section className="py-12 md:py-16 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 md:px-6">
          <div className="text-center mb-8 md:mb-12">
            <div className="inline-flex items-center gap-2 text-amber-600 font-semibold text-sm mb-3">
              <Award className="w-4 h-4" />
              {language === 'ar' ? 'ماركات عالمية' : 'Global Brands'}
            </div>
            <h2 className="text-2xl md:text-3xl lg:text-4xl font-bold text-gray-900 mb-4">
              {language === 'ar' ? 'تسوق حسب الماركة' : 'Shop by Brand'}
            </h2>
            <p className="text-gray-600 max-w-2xl mx-auto text-sm md:text-base">
              {language === 'ar'
                ? 'أفضل الماركات العالمية في مكان واحد'
                : 'The best global brands in one place'}
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 md:gap-6">
              {[...Array(8)].map((_, i) => (
                <div key={i} className="animate-pulse bg-gray-200 rounded-xl h-32 md:h-40"></div>
              ))}
            </div>
          ) : brands.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 md:gap-6">
              {brands.map((brand) => (
                <Link
                  key={brand.id}
                  to={`/shop?brand=${brand.slug}`}
                  className="group bg-white rounded-xl p-6 md:p-8 shadow-sm hover:shadow-xl transition-all duration-300 border border-gray-100 flex flex-col items-center justify-center h-32 md:h-40"
                >
                  <div className="w-full h-full flex items-center justify-center">
                    {brand.logo_url ? (
                      <img
                        src={brand.logo_url}
                        alt={language === 'ar' ? brand.name_ar : brand.name}
                        className="max-w-full max-h-full object-contain transition-transform duration-300 group-hover:scale-110"
                        loading="lazy"
                      />
                    ) : (
                      <span className="text-lg md:text-xl font-bold text-gray-700 group-hover:text-amber-600 transition-colors">
                        {language === 'ar' ? brand.name_ar : brand.name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs md:text-sm text-gray-500 mt-2 font-medium">
                    {language === 'ar' ? brand.name_ar : brand.name}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-gray-500">
              {language === 'ar' ? 'لا توجد ماركات متاحة حالياً' : 'No brands available'}
            </div>
          )}

          <div className="text-center mt-8 md:mt-12">
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 md:px-8 py-3 md:py-4 bg-black text-white rounded-full font-semibold hover:bg-gray-800 transition-colors shadow-lg hover:shadow-xl text-sm md:text-base"
            >
              {language === 'ar' ? 'عرض جميع الماركات' : 'View All Brands'}
              <ArrowRight className="w-4 h-4 md:w-5 md:h-5 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </section>

      {/* 7. Why Choose Us */}
      <section className="py-16 md:py-24 bg-white border-t border-gray-100">
        <div className="max-w-7xl mx-auto px-4 md:px-6 text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12">
            {language === 'ar' ? 'لماذا تختارنا؟' : 'Why Choose Us?'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
            <div className="p-6 rounded-2xl hover:bg-gray-50 transition-colors duration-300">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-black flex items-center justify-center">
                <Award className="w-8 h-8 text-amber-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">
                {language === 'ar' ? 'ماركات عالمية أصلية' : 'Authentic Global Brands'}
              </h3>
              <p className="text-gray-600 leading-relaxed">
                {language === 'ar'
                  ? 'نستورد لك أفضل الماركات العالمية بضمان الأصالة والجودة العالية'
                  : 'We import the best global brands with guaranteed authenticity and high quality'}
              </p>
            </div>

            <div className="p-6 rounded-2xl hover:bg-gray-50 transition-colors duration-300">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-black flex items-center justify-center">
                <Truck className="w-8 h-8 text-amber-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">
                {language === 'ar' ? 'شحن سريع وآمن' : 'Fast & Secure Shipping'}
              </h3>
              <p className="text-gray-600 leading-relaxed">
                {language === 'ar'
                  ? 'توصيل سريع لجميع محافظات مصر مع شحن مجاني للطلبات المميزة'
                  : 'Fast delivery to all Egyptian governorates with free shipping on premium orders'}
              </p>
            </div>

            <div className="p-6 rounded-2xl hover:bg-gray-50 transition-colors duration-300">
              <div className="w-16 h-16 mx-auto mb-6 rounded-full bg-black flex items-center justify-center">
                <ShieldCheck className="w-8 h-8 text-amber-500" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-3">
                {language === 'ar' ? 'ضمان استرجاع 14 يوم' : '14-Day Return Guarantee'}
              </h3>
              <p className="text-gray-600 leading-relaxed">
                {language === 'ar'
                  ? 'تسوق بثقة تامة مع سياسة استرجاع واستبدال مرنة خلال 14 يوماً'
                  : 'Shop with complete confidence with our flexible 14-day return and exchange policy'}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
