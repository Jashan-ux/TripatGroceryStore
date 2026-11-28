import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductRail } from '@/components/catalogue/ProductRail';
import { AdminStoreViewProvider } from '@/features/store/StorePreviewContext';
import { StorefrontAdminProvider } from '@/features/store/StorefrontAdminContext';
import { renderWithProviders } from '@/test/render';

const reorderMock = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock('@/admin/adminCatalogue', () => ({
  bustCatalogue: vi.fn(),
  useReorderProducts: () => ({ mutateAsync: reorderMock.mutateAsync }),
}));

const products = [
  { id: 'product-a', name: 'Alpha', slug: 'alpha' },
  { id: 'product-b', name: 'Bravo', slug: 'bravo' },
  { id: 'product-c', name: 'Charlie', slug: 'charlie' },
].map((product, index) => ({
  ...product,
  category_slug: 'pantry',
  category_name: 'Pantry',
  brand_name: 'MSG',
  unit_label: '1 pack',
  mrp_paise: 12000,
  price_paise: 10000,
  discount_percent: 0,
  image_url: null,
  rating: 4.5,
  stock: 8,
  in_stock: true,
  tags: [],
  has_variants: false,
  index,
}));

function renderRail() {
  return renderWithProviders(
    <AdminStoreViewProvider value>
      <StorefrontAdminProvider value={{ editProduct: vi.fn() }}>
        <ProductRail title="Pantry" href="/category/pantry" products={products} />
      </StorefrontAdminProvider>
    </AdminStoreViewProvider>,
  );
}

function shownOrder() {
  return screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('ProductRail optimistic reordering', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            environment: 'test',
            store_name: 'Store',
            store_phone: '',
            store_address: '',
            store_maps_url: '',
            feedback_email: '',
            phone_otp_enabled: false,
            turnstile_enabled: false,
            supabase_url: '',
            supabase_anon_key: '',
            vapid_public_key: '',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    reorderMock.mutateAsync.mockReset();
  });

  it('swaps cards immediately and accepts another click while a save is pending', async () => {
    const user = userEvent.setup();
    const firstSave = deferred<{ updated_count: number }>();
    const secondSave = deferred<{ updated_count: number }>();
    reorderMock.mutateAsync.mockReturnValueOnce(firstSave.promise).mockReturnValueOnce(secondSave.promise);
    renderRail();

    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    expect(reorderMock.mutateAsync).toHaveBeenNthCalledWith(1, {
      product_ids: ['product-b', 'product-a', 'product-c'],
    });

    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(reorderMock.mutateAsync).toHaveBeenCalledTimes(1);

    await act(async () => firstSave.resolve({ updated_count: 3 }));
    await waitFor(() => expect(reorderMock.mutateAsync).toHaveBeenCalledTimes(2));
    expect(reorderMock.mutateAsync).toHaveBeenNthCalledWith(2, {
      product_ids: ['product-b', 'product-c', 'product-a'],
    });
    await act(async () => secondSave.resolve({ updated_count: 3 }));
    expect(shownOrder()).toEqual(['Bravo', 'Charlie', 'Alpha']);
  });

  it('rolls back only after the latest save fails, then clears the error on success', async () => {
    const user = userEvent.setup();
    const failedSave = deferred<{ updated_count: number }>();
    const retrySave = deferred<{ updated_count: number }>();
    reorderMock.mutateAsync.mockReturnValueOnce(failedSave.promise).mockReturnValueOnce(retrySave.promise);
    renderRail();

    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    await act(async () => failedSave.reject(new Error('Network unavailable')));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save shelf order: Network unavailable');
    expect(shownOrder()).toEqual(['Alpha', 'Bravo', 'Charlie']);

    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    await act(async () => retrySave.resolve({ updated_count: 3 }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });
});
