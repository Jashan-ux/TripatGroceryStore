import { ShoppingBag } from 'lucide-react';
import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';

import { useCart } from '@/features/cart/useCart';
import { toQuoteItems, useQuote } from '@/features/orders/queries';
import { formatPaise } from '@/lib/utils';

/**
 * Sticky mobile basket action. The displayed amount uses the server quote when
 * available; the locally stored prices are only a preview while it loads.
 * Hidden on cart/checkout, where the basket and order action are already shown.
 */
export function CartBar() {
  const cart = useCart();
  const { pathname } = useLocation();
  const items = useMemo(() => toQuoteItems(cart.lines), [cart.lines]);
  const quote = useQuote(items);
  const hidden = cart.itemCount === 0 || pathname === '/cart' || pathname.startsWith('/checkout');

  if (hidden) return null;

  const totalPaise = quote.data?.total_paise ?? cart.subtotalPaise;

  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom))] z-30 px-3 pb-2 md:hidden">
      <Link
        to="/cart"
        className="mx-auto flex max-w-lg items-center justify-between gap-3 rounded-xl bg-primary px-4 py-2.5 text-primary-foreground shadow-elev2"
        aria-label={`Place order: ${cart.itemCount} item${cart.itemCount === 1 ? '' : 's'}, net ${formatPaise(totalPaise)}`}
      >
        <span className="flex items-center gap-2 text-sm font-semibold">
          <ShoppingBag className="size-4" aria-hidden="true" />
          {cart.itemCount} item{cart.itemCount === 1 ? '' : 's'}
        </span>
        <span className="text-sm font-extrabold tabular-nums">{formatPaise(totalPaise)}</span>
        <span className="rounded-lg bg-white/20 px-2 py-1 text-xs font-bold">Place order</span>
      </Link>
    </div>
  );
}
