import type { ProductCardOut } from '@tripat/api-client';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, Check, ChevronRight, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { bustCatalogue, useReorderProducts } from '@/admin/adminCatalogue';
import { ProductCard } from '@/components/catalogue/ProductCard';
import { Button } from '@/components/ui/button';
import { useAdminStoreView } from '@/features/store/StorePreviewContext';

/** One horizontally sortable card, isolated so its drag hook is called per item. */
function SortableRailProduct({
  product,
  index,
  active,
  onMoveLeft,
  onMoveRight,
}: {
  product: ProductCardOut;
  index: number;
  active: boolean;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: product.id,
    disabled: !active,
  });

  return (
    <li
      ref={setNodeRef}
      data-product-id={product.id}
      className="w-[46%] shrink-0 xs:w-[44%] sm:w-[31%] lg:w-[23%]"
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
    >
      <ProductCard
        product={product}
        reorderMode={active}
        position={index + 1}
        dragHandleProps={{ ...attributes, ...listeners }}
        onMoveLeft={onMoveLeft}
        onMoveRight={onMoveRight}
        isDragging={isDragging}
      />
    </li>
  );
}

/**
 * Horizontally scrolling rail. Admins can stage a shelf order locally, then
 * persist the complete order in one request. Normal storefront mode stays clean.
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
  const { mutateAsync, isPending } = useReorderProducts();
  const incomingIds = useMemo(() => products.map((product) => product.id), [products]);
  const [orderedIds, setOrderedIds] = useState(incomingIds);
  const [reorderMode, setReorderMode] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const originalOrderRef = useRef(incomingIds);
  const savedOrderRef = useRef<string[] | null>(null);
  const saveInFlightRef = useRef(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Refresh product membership/content normally, but never let a stale response
  // replace an order this component has just saved.
  useEffect(() => {
    if (reorderMode || isPending) return;
    const saved = savedOrderRef.current;
    const sameSavedProducts =
      saved !== null &&
      incomingIds.length === saved.length &&
      incomingIds.every((id) => saved.includes(id));
    if (sameSavedProducts && incomingIds.some((id, index) => id !== saved[index])) return;
    if (sameSavedProducts) savedOrderRef.current = null;
    setOrderedIds((current) =>
      current.length === incomingIds.length &&
      current.every((id, index) => id === incomingIds[index])
        ? current
        : incomingIds,
    );
  }, [incomingIds, isPending, reorderMode]);

  const productsById = new Map(products.map((product) => [product.id, product]));
  const orderedProducts = orderedIds
    .map((id) => productsById.get(id))
    .filter((product): product is ProductCardOut => Boolean(product));
  for (const product of products) {
    if (!orderedIds.includes(product.id)) orderedProducts.push(product);
  }
  const headingId = `rail-${href.replace(/[^a-z0-9]+/gi, '-')}`;

  if (orderedProducts.length === 0) return null;

  const enterReorderMode = () => {
    originalOrderRef.current = orderedProducts.map((product) => product.id);
    setOrderedIds(originalOrderRef.current);
    setSaveError(null);
    setReorderMode(true);
  };

  const cancelReorder = () => {
    setOrderedIds([...originalOrderRef.current]);
    setSaveError(null);
    setReorderMode(false);
  };

  const moveProduct = (id: string, direction: -1 | 1) => {
    setOrderedIds((current) => {
      const index = current.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      return arrayMove(current, index, target);
    });
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setOrderedIds((current) => {
      const from = current.indexOf(String(active.id));
      const to = current.indexOf(String(over.id));
      return from < 0 || to < 0 ? current : arrayMove(current, from, to);
    });
  };

  const saveOrder = async () => {
    if (saveInFlightRef.current) return;
    saveInFlightRef.current = true;
    const finalOrder = [...orderedIds];
    setSaveError(null);
    try {
      await mutateAsync({ product_ids: finalOrder });
      savedOrderRef.current = finalOrder;
      setOrderedIds(finalOrder);
      setReorderMode(false);
      bustCatalogue(queryClient);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      saveInFlightRef.current = false;
    }
  };

  return (
    <section aria-labelledby={headingId} className="container min-w-0 pt-6">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-base font-bold tracking-tight sm:text-lg">
            {title}
          </h2>
          {subtitle && <p className="text-xs text-muted-foreground sm:text-sm">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isAdmin && !reorderMode && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="min-h-9 gap-1.5 px-2 text-xs text-muted-foreground"
              aria-label={`Reorder products in ${title}`}
              aria-pressed={false}
              onClick={enterReorderMode}
            >
              <ArrowLeftRight aria-hidden="true" className="size-4" />
              <span className="hidden xs:inline">Reorder</span>
            </Button>
          )}
          <Link
            to={href}
            className="inline-flex min-h-touch items-center gap-0.5 text-sm font-semibold text-primary-700 hover:text-primary-900"
          >
            See all
            <span className="sr-only">{title}</span>
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {reorderMode && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-200 bg-primary-50/80 p-3 dark:border-primary-900 dark:bg-primary-950/40">
          <p className="min-w-0 flex-1 text-sm font-medium text-foreground">
            Reorder <span className="font-semibold">{title}</span> · drag, use arrows, then save.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={cancelReorder}
              disabled={isPending}
            >
              <X aria-hidden="true" /> Cancel
            </Button>
            <Button type="button" size="sm" onClick={() => void saveOrder()} disabled={isPending}>
              <Check aria-hidden="true" /> {isPending ? 'Saving…' : 'Save order'}
            </Button>
          </div>
        </div>
      )}

      {saveError && reorderMode && (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning"
        >
          Could not save shelf order: {saveError}. Your arrangement is still here; retry Save order.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToHorizontalAxis]}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={orderedProducts.map((product) => product.id)}
          strategy={horizontalListSortingStrategy}
        >
          <ul className="rail -mx-1 min-w-0 px-1" aria-label={`${title} products`}>
            {orderedProducts.map((product, index) => (
              <SortableRailProduct
                key={product.id}
                product={product}
                index={index}
                active={isAdmin && reorderMode}
                onMoveLeft={index > 0 ? () => moveProduct(product.id, -1) : undefined}
                onMoveRight={
                  index < orderedProducts.length - 1 ? () => moveProduct(product.id, 1) : undefined
                }
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </section>
  );
}
