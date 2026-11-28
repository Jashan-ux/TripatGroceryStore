import type { ProductCardOut } from '@tripat/api-client';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { bustCatalogue, useReorderProducts } from '@/admin/adminCatalogue';
import { ProductCard } from '@/components/catalogue/ProductCard';
import { useAdminStoreView } from '@/features/store/StorePreviewContext';

/**
 * Horizontally scrolling rail. It is a real list (`<ul>`) so screen readers
 * announce "list, 8 items", and the heading links to the full category page.
 */
export function ProductRail({
  title,
  subtitle,
  href,
  products,
}: {
  title: string;
  subtitle?: string;
  href: string;
  products: ProductCardOut[];
}) {
  const isAdmin = useAdminStoreView();
  const queryClient = useQueryClient();
  const { mutateAsync } = useReorderProducts();
  const incomingIds = products.map((product) => product.id);
  const [orderedIds, setOrderedIds] = useState(incomingIds);
  const [, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const orderedRef = useRef(incomingIds);
  const persistedRef = useRef(incomingIds);
  const savingRef = useRef(false);
  const desiredVersionRef = useRef(0);
  const persistedVersionRef = useRef(0);
  // Accept normal catalogue updates only while there is no unsaved local order.
  useEffect(() => {
    if (savingRef.current || desiredVersionRef.current !== persistedVersionRef.current) return;
    const currentIds = products.map((product) => product.id);
    const sameProducts =
      currentIds.length === persistedRef.current.length &&
      currentIds.every((id) => persistedRef.current.includes(id));
    // A query started during a save may return an older ordering after the
    // newest save has completed. Keep the acknowledged local order in that case.
    if (sameProducts && currentIds.some((id, index) => id !== persistedRef.current[index])) return;
    orderedRef.current = currentIds;
    persistedRef.current = currentIds;
    setOrderedIds(currentIds);
  }, [products]);

  const persistLatest = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    let savedAny = false;
    try {
      while (persistedVersionRef.current !== desiredVersionRef.current) {
        const version = desiredVersionRef.current;
        const ids = [...orderedRef.current];
        try {
          await mutateAsync({ product_ids: ids });
          persistedRef.current = ids;
          persistedVersionRef.current = version;
          savedAny = true;
          setSaveError(null);
        } catch (error) {
          // A newer click already represents the user's intent; try that latest
          // order rather than reverting it because an older request failed.
          if (version !== desiredVersionRef.current) continue;
          desiredVersionRef.current = persistedVersionRef.current;
          orderedRef.current = [...persistedRef.current];
          setOrderedIds([...persistedRef.current]);
          setSaveError(error instanceof Error ? error.message : 'Please try again.');
        }
      }
    } finally {
      if (savedAny) bustCatalogue(queryClient);
      savingRef.current = false;
      setSaving(false);
    }
  }, [mutateAsync, queryClient]);

  const moveProduct = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    const latest = orderedRef.current;
    if (target < 0 || target >= latest.length) return;
    const next = [...latest];
    [next[index], next[target]] = [next[target]!, next[index]!];
    orderedRef.current = next;
    desiredVersionRef.current += 1;
    setOrderedIds(next);
    void persistLatest();
  };

  const productById = new Map(products.map((product) => [product.id, product]));
  const visibleProducts = orderedIds
    .map((id) => productById.get(id))
    .filter((product): product is ProductCardOut => Boolean(product));
  // Include products added by a catalogue refresh without disturbing the order
  // already visible for the current shelf.
  for (const product of products) {
    if (!orderedIds.includes(product.id)) visibleProducts.push(product);
  }
  if (visibleProducts.length === 0) return null;
  const headingId = `rail-${href.replace(/[^a-z0-9]+/gi, '-')}`;

  return (
    <section aria-labelledby={headingId} className="container pt-6">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id={headingId} className="text-base font-bold tracking-tight sm:text-lg">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-muted-foreground sm:text-sm">{subtitle}</p>}
        </div>
        <Link
          to={href}
          className="inline-flex min-h-touch items-center gap-0.5 text-sm font-semibold text-primary-700 hover:text-primary-900"
        >
          See all
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
      <ul className="rail -mx-1 px-1">
        {visibleProducts.map((product, index) => (
          <li key={product.id} className="w-[46%] shrink-0 xs:w-[44%] sm:w-[31%] lg:w-[23%]">
            <ProductCard
              product={product}
              onMoveLeft={isAdmin && index > 0 ? () => moveProduct(index, -1) : undefined}
              onMoveRight={
                isAdmin && index < visibleProducts.length - 1
                  ? () => moveProduct(index, 1)
                  : undefined
              }
            />
          </li>
        ))}
      </ul>
      {isAdmin && (
        <p className="mt-1 text-xs text-muted-foreground">
          Use the arrows on a product to change its place in this shelf.
        </p>
      )}
      {isAdmin && saveError && (
        <p role="alert" className="mt-2 text-xs text-warning">
          Could not save shelf order: {saveError}
        </p>
      )}
    </section>
  );
}
