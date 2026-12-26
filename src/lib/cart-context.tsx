import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth-context';
import { Product, ProductVariant } from '../types';
import toast from 'react-hot-toast';

interface CartItem {
  id: string;
  product_id: string;
  product?: any;
  variant_id?: string;
  variant?: any;
  quantity: number;
  price: number;
}

interface CartContextType {
  items: CartItem[];
  loading: boolean;
  subtotal: number;
  discount: number;
  total: number;
  itemCount: number;
  addItem: (product: Product, variant: ProductVariant | null, quantity?: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  clearCart: () => Promise<void>;
  applyCoupon: (code: string) => Promise<{ success: boolean; message: string }>;
  removeCoupon: () => void;
  couponCode: string | null;
  couponDiscount: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

let snapshotCachePromise: Promise<{
  productsById: Map<string, any>;
  categoriesById: Map<string, any>;
} | null> | null = null;

async function getSnapshotCatalogMaps() {
  if (!snapshotCachePromise) {
    snapshotCachePromise = fetch('/catalog-snapshot.json', { cache: 'default' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        const productsById = new Map<string, any>();
        const categoriesById = new Map<string, any>();

        for (const cat of data?.categories || []) {
          if (cat?.id !== undefined) categoriesById.set(String(cat.id), cat);
        }
        for (const prod of data?.products || []) {
          if (prod?.id !== undefined) {
            const cat =
              prod.category_id !== undefined
                ? categoriesById.get(String(prod.category_id)) || null
                : null;
            productsById.set(String(prod.id), { ...prod, categories: cat });
          }
        }
        return { productsById, categoriesById };
      })
      .catch(() => null);
  }
  return snapshotCachePromise;
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [couponCode, setCouponCode] = useState<string | null>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const lastFetchedUserIdRef = useRef<string | null>(null);

  const userId = user?.id ?? null;

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = couponDiscount;
  const total = subtotal - discount;

  useEffect(() => {
    let active = true;

    if (userId) {
      if (lastFetchedUserIdRef.current === userId) {
        setLoading(false);
        return;
      }
      lastFetchedUserIdRef.current = userId;
      fetchCartItems(userId, () => active);
    } else {
      lastFetchedUserIdRef.current = null;
      const savedCart = localStorage.getItem('cart');
      if (savedCart) {
        try {
          setItems(JSON.parse(savedCart));
        } catch {
          localStorage.removeItem('cart');
        }
      }
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      localStorage.setItem('cart', JSON.stringify(items));
    }
  }, [items, userId]);

  const fetchCartItems = async (targetUserId: string, isActive: () => boolean = () => true) => {
    try {
      const { data, error } = await supabase
        .from('cart_items')
        .select(`
          id,
          product_id,
          variant_id,
          quantity,
          product_variants (*)
        `)
        .eq('user_id', targetUserId);

      if (error) throw error;
      if (!isActive()) return;

      const rows = data || [];
      const snapshotMaps = await getSnapshotCatalogMaps();
      const missingProductIds = Array.from(
        new Set(
          rows
            .map((row: any) => String(row.product_id))
            .filter((pid) => !snapshotMaps?.productsById.has(pid))
        )
      );

      const fallbackProductsById = new Map<string, any>();
      if (missingProductIds.length > 0) {
        const { data: dbProducts } = await supabase
          .from('products')
          .select('*, categories (*)')
          .in('id', missingProductIds);
        for (const prod of dbProducts || []) {
          fallbackProductsById.set(String(prod.id), prod);
        }
      }

      if (!isActive()) return;

      const cartItems: CartItem[] = rows.map((item: any) => {
        const pid = String(item.product_id);
        const product =
          snapshotMaps?.productsById.get(pid) || fallbackProductsById.get(pid) || undefined;
        const adjustment = Number(item.product_variants?.price_adjustment || 0);
        const basePrice = Number(product?.price ?? 0);

        return {
          id: item.id,
          product_id: item.product_id,
          product,
          variant_id: item.variant_id,
          variant: item.product_variants,
          quantity: item.quantity,
          price: basePrice + adjustment,
        };
      });

      setItems(cartItems);
    } catch (error) {
      console.error('Error fetching cart:', error);
    } finally {
      if (isActive()) setLoading(false);
    }
  };

  const addItem = async (product: Product, variant: ProductVariant | null, quantity = 1) => {
    try {
      const cartItemId = variant ? `${product.id}-${variant.id}` : `${product.id}-default`;
      const finalPrice =
        Number(product.price || 0) +
        (variant
          ? Number((variant as ProductVariant & { price_adjustment?: number }).price_adjustment || 0)
          : 0);

      const existingIndex = items.findIndex((item) => item.id === cartItemId);

      if (existingIndex > -1) {
        const newQuantity = items[existingIndex].quantity + quantity;
        await updateQuantity(items[existingIndex].id, newQuantity);
        toast.success('تم تحديث الكمية في السلة');
        return;
      }

      const newItem: CartItem = {
        id: cartItemId,
        product_id: product.id,
        product,
        variant_id: variant?.id,
        variant,
        quantity,
        price: finalPrice,
      };

      if (user) {
        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();

          if (session?.user?.id) {
            const { data, error } = await supabase
              .from('cart_items')
              .insert({
                user_id: session.user.id,
                product_id: product.id,
                variant_id: variant?.id || null,
                quantity,
              })
              .select('id')
              .single();

            if (!error && data) {
              newItem.id = data.id;
            }
          }
        } catch (err) {
          console.error('Supabase save error:', err);
        }
      }

      setItems((prev) => [...prev, newItem]);
      toast.success('تمت إضافة المنتج للسلة بنجاح');
    } catch (error) {
      console.error('Error adding to cart:', error);
      toast.error('حدث خطأ أثناء الإضافة للسلة');
    }
  };

  const removeItem = async (itemId: string) => {
    if (user) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user?.id) {
          await supabase
            .from('cart_items')
            .delete()
            .eq('id', itemId)
            .eq('user_id', session.user.id);
        }
      } catch (error) {
        console.error('Error removing from cart:', error);
      }
    }
    setItems((prev) => prev.filter((item) => item.id !== itemId));
  };

  const updateQuantity = async (itemId: string, quantity: number) => {
    if (quantity < 1) {
      await removeItem(itemId);
      return;
    }

    if (user) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user?.id) {
          await supabase
            .from('cart_items')
            .update({ quantity, updated_at: new Date().toISOString() })
            .eq('id', itemId)
            .eq('user_id', session.user.id);
        }
      } catch (error) {
        console.error('Error updating cart:', error);
      }
    }

    setItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, quantity } : item))
    );
  };

  const clearCart = async () => {
    if (user) {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user?.id) {
          await supabase.from('cart_items').delete().eq('user_id', session.user.id);
        }
      } catch (error) {
        console.error('Error clearing cart:', error);
      }
    }
    setItems([]);
    setCouponCode(null);
    setCouponDiscount(0);
  };

  const applyCoupon = async (code: string): Promise<{ success: boolean; message: string }> => {
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', code.toUpperCase())
        .eq('is_active', true)
        .single();

      if (error || !data) {
        return { success: false, message: 'كود الخصم غير صحيح' };
      }

      const now = new Date();
      const startsAt = new Date(data.starts_at);
      const expiresAt = new Date(data.expires_at);

      if (now < startsAt || now > expiresAt) {
        return { success: false, message: 'كود الخصم منتهي الصلاحية' };
      }

      if (data.max_uses && data.uses_count >= data.max_uses) {
        return { success: false, message: 'تم استخدام هذا الكود بالحد الأقصى' };
      }

      if (data.min_order_amount && subtotal < data.min_order_amount) {
        return {
          success: false,
          message: `الحد الأدنى للطلب لتفعيل الكود هو ${data.min_order_amount} ج.م`,
        };
      }

      const discountAmount =
        data.type === 'percentage' ? (subtotal * data.value) / 100 : data.value;

      setCouponCode(code.toUpperCase());
      setCouponDiscount(discountAmount);
      return { success: true, message: 'تم تطبيق كود الخصم بنجاح' };
    } catch {
      return { success: false, message: 'حدث خطأ أثناء تطبيق الكود' };
    }
  };

  const removeCoupon = () => {
    setCouponCode(null);
    setCouponDiscount(0);
  };

  return (
    <CartContext.Provider
      value={{
        items,
        loading,
        subtotal,
        discount,
        total,
        itemCount,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        applyCoupon,
        removeCoupon,
        couponCode,
        couponDiscount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
