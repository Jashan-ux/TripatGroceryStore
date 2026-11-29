import { BellRing, LayoutGrid, Plus, Upload, Warehouse } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { StorefrontProductEditor } from '@/admin/StorefrontProductEditor';
import { useNewOrderCount } from '@/admin/adminOrders';
import { Button } from '@/components/ui/button';

export function StorefrontAdminBar() {
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const newOrders = useNewOrderCount();
  const newOrderCount = newOrders.data?.total ?? 0;

  return (
    <>
      <section aria-label="Store management" className="border-b border-primary/20 bg-primary/5">
        <div className="container flex max-w-screen-2xl flex-wrap items-center gap-2 py-2">
          <span className="mr-auto text-xs font-bold uppercase tracking-wide text-primary">
            Admin store view
          </span>
          <Button asChild variant="outline" size="sm" className="relative px-2 sm:px-3">
            <Link
              to="/admin/orders"
              aria-label={
                newOrderCount > 0
                  ? `${newOrderCount} new order${newOrderCount === 1 ? '' : 's'}. Open order queue`
                  : 'Open order queue'
              }
            >
              <BellRing aria-hidden="true" />
              <span className="hidden sm:inline">Orders</span>
              {newOrderCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -top-1 min-w-5 rounded-full bg-destructive px-1 text-center text-[10px] font-bold leading-5 text-destructive-foreground"
                >
                  {newOrderCount > 99 ? '99+' : newOrderCount}
                </span>
              )}
            </Link>
          </Button>
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" /> Add product
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/products?bulk=1">
              <Upload aria-hidden="true" /> Bulk add
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="sm:hidden" aria-label="Categories">
            <Link to="/admin/categories">
              <LayoutGrid aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/admin/categories">
              <LayoutGrid aria-hidden="true" /> Categories
            </Link>
          </Button>
          <Button asChild variant="ghost" size="icon" className="sm:hidden" aria-label="Inventory">
            <Link to="/admin/inventory">
              <Warehouse aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/admin/inventory">
              <Warehouse aria-hidden="true" /> Stock
            </Link>
          </Button>
        </div>
        {notice && (
          <div className="container max-w-screen-2xl pb-2">
            <p
              role="status"
              className="rounded-md bg-success-soft px-3 py-1.5 text-sm text-success"
            >
              {notice}
            </p>
          </div>
        )}
      </section>
      <StorefrontProductEditor
        open={adding}
        productId={null}
        onClose={() => setAdding(false)}
        onSaved={setNotice}
      />
    </>
  );
}
