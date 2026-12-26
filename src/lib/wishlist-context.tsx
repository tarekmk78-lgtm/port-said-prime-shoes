import { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { supabase } from './supabase';
import { useAuth } from './auth-context';
import { Product } from '../types';

interface WishlistContextType {
  productIds: string[];
  products: Product[];
  loading: boolean;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (product: Product) => Promise<boolean>;
  removeFromWishlist: (productId: string) => Promise<void>;
}

const WishlistContext = createContext<WishlistContextType | undefined>(undefined);

const GUEST_KEY = 'wishlist_guest_ids';

let snapshotCachePromise: Promise<{
  productsById: Map<string, Product>;
  categoriesById: Map<string, any>;
} | null> | null = null;

async function getSnapshotCatalogMaps() {
  if (!snapshotCachePromise) {
    snapshotCachePromise = fetch('/catalog-snapshot.json', { cache: 'default' })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        const productsById = new Map<string, Product>();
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

async function resolveProductsFromSnapshotOrDb(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];

  const uniqueIds = Array.from(new Set(ids.map(String)));
  const snapshotMaps = await getSnapshotCatalogMaps();

  const resolvedById = new Map<string, Product>();
  const missingIds: string[] = [];

  for (const id of uniqueIds) {
    const snapProd = snapshotMaps?.productsById.get(id);
    if (snapProd) {
      resolvedById.set(id, snapProd);
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length > 0) {
    const { data, error } = await supabase
      .from('products')
      .select('*, categories(*)')
      .in('id', missingIds);
    if (error) throw error;
    for (const prod of data || []) {
      resolvedById.set(String(prod.id), prod);
    }
  }

  return uniqueIds.map((id) => resolvedById.get(id)).filter((p): p is Product => Boolean(p));
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [productIds, setProductIds] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const userId = user?.id ?? null;

  useEffect(() => {
    let active = true;

    async function syncWishlist() {
      if (userId) {
        const key = `user:${userId}`;
        if (lastFetchedKeyRef.current === key) {
          setLoading(false);
          return;
        }
        lastFetchedKeyRef.current = key;
        await migrateGuestWishlist(userId);
        if (!active) return;
        await fetchFromSupabase(userId, () => active);
      } else {
        const saved = localStorage.getItem(GUEST_KEY);
        let ids: string[] = [];
        if (saved) {
          try {
            ids = JSON.parse(saved);
          } catch {
            localStorage.removeItem(GUEST_KEY);
          }
        }
        const key = `guest:${ids.join(',')}`;
        setProductIds(ids);
        if (lastFetchedKeyRef.current === key) {
          setLoading(false);
          return;
        }
        lastFetchedKeyRef.current = key;
        await fetchProductsByIds(ids, () => active);
      }
    }

    syncWishlist();

    return () => {
      active = false;
    };
  }, [userId]);

  async function migrateGuestWishlist(targetUserId: string) {
    const saved = localStorage.getItem(GUEST_KEY);
    let guestIds: string[] = [];
    if (saved) {
      try {
        guestIds = JSON.parse(saved);
      } catch {
        localStorage.removeItem(GUEST_KEY);
        return;
      }
    }
    if (guestIds.length === 0) return;
    try {
      await supabase
        .from('wishlists')
        .upsert(guestIds.map((product_id) => ({ user_id: targetUserId, product_id })), {
          onConflict: 'user_id,product_id',
          ignoreDuplicates: true,
        });
    } catch (error) {
      console.error('Error migrating guest wishlist:', error);
    } finally {
      localStorage.removeItem(GUEST_KEY);
    }
  }

  async function fetchFromSupabase(targetUserId: string, isActive: () => boolean = () => true) {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('wishlists')
        .select('product_id')
        .eq('user_id', targetUserId);
      if (error) throw error;
      if (!isActive()) return;

      const ids = Array.from(
        new Set((data || []).map((row: any) => String(row.product_id)).filter(Boolean))
      );
      const prods = await resolveProductsFromSnapshotOrDb(ids);
      if (!isActive()) return;

      setProductIds(ids);
      setProducts(prods);
    } catch (error) {
      console.error('Error fetching wishlist:', error);
    } finally {
      if (isActive()) setLoading(false);
    }
  }

  async function fetchProductsByIds(ids: string[], isActive: () => boolean = () => true) {
    setLoading(true);
    try {
      if (ids.length === 0) {
        if (isActive()) setProducts([]);
        return;
      }
      const prods = await resolveProductsFromSnapshotOrDb(ids);
      if (!isActive()) return;
      setProducts(prods);
    } catch (error) {
      console.error('Error fetching wishlist products:', error);
    } finally {
      if (isActive()) setLoading(false);
    }
  }

  function isWishlisted(productId: string) {
    return productIds.includes(String(productId));
  }

  async function toggleWishlist(product: Product): Promise<boolean> {
    const pid = String(product.id);
    const currentlyWishlisted = productIds.includes(pid);

    if (user) {
      try {
        if (currentlyWishlisted) {
          await supabase
            .from('wishlists')
            .delete()
            .eq('user_id', user.id)
            .eq('product_id', product.id);
          setProductIds((prev) => prev.filter((id) => id !== pid));
          setProducts((prev) => prev.filter((p) => String(p.id) !== pid));
        } else {
          await supabase
            .from('wishlists')
            .insert({ user_id: user.id, product_id: product.id });
          setProductIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]));
          setProducts((prev) =>
            prev.some((p) => String(p.id) === pid) ? prev : [...prev, product]
          );
        }
        if (lastFetchedKeyRef.current?.startsWith(`user:${user.id}`)) {
          lastFetchedKeyRef.current = `user:${user.id}`;
        }
      } catch (error) {
        console.error('Error toggling wishlist:', error);
        return currentlyWishlisted;
      }
    } else {
      const next = currentlyWishlisted
        ? productIds.filter((id) => id !== pid)
        : Array.from(new Set([...productIds, pid]));
      setProductIds(next);
      localStorage.setItem(GUEST_KEY, JSON.stringify(next));
      setProducts((prev) =>
        currentlyWishlisted
          ? prev.filter((p) => String(p.id) !== pid)
          : prev.some((p) => String(p.id) === pid)
            ? prev
            : [...prev, product]
      );
      lastFetchedKeyRef.current = `guest:${next.join(',')}`;
    }

    return !currentlyWishlisted;
  }

  async function removeFromWishlist(productId: string) {
    const pid = String(productId);
    if (user) {
      await supabase
        .from('wishlists')
        .delete()
        .eq('user_id', user.id)
        .eq('product_id', productId);
    } else {
      const next = productIds.filter((id) => id !== pid);
      localStorage.setItem(GUEST_KEY, JSON.stringify(next));
    }
    const updatedIds = productIds.filter((id) => id !== pid);
    setProductIds(updatedIds);
    setProducts((prev) => prev.filter((p) => String(p.id) !== pid));
    lastFetchedKeyRef.current = user
      ? `user:${user.id}`
      : `guest:${updatedIds.join(',')}`;
  }

  return (
    <WishlistContext.Provider
      value={{ productIds, products, loading, isWishlisted, toggleWishlist, removeFromWishlist }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error('useWishlist must be used within a WishlistProvider');
  }
  return context;
}
