import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductRail } from '@/components/catalogue/ProductRail';
import { AdminStoreViewProvider } from '@/features/store/StorePreviewContext';
import { StorefrontAdminProvider } from '@/features/store/StorefrontAdminContext';
import { renderWithProviders } from '@/test/render';

const reorderMock = vi.hoisted(() => ({ mutateAsync: vi.fn(), bustCatalogue: vi.fn() }));
vi.mock('@/admin/adminCatalogue', () => ({
  bustCatalogue: reorderMock.bustCatalogue,
  useReorderProducts: () => ({ mutateAsync: reorderMock.mutateAsync, isPending: false }),
}));

const products = [
  { id: 'product-a', name: 'Alpha', slug: 'alpha' },
  { id: 'product-b', name: 'Bravo', slug: 'bravo' },
  { id: 'product-c', name: 'Charlie', slug: 'charlie' },
].map((product) => ({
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
}));

function renderRail(isAdmin = true) {
  return renderWithProviders(
    <AdminStoreViewProvider value={isAdmin}>
      <StorefrontAdminProvider value={isAdmin ? { editProduct: vi.fn() } : null}>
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

describe('ProductRail reorder mode', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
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
    reorderMock.bustCatalogue.mockReset();
  });

  it('shows no per-card controls in normal mode and enters reorder mode without a request', async () => {
    const user = userEvent.setup();
    renderRail();

    expect(
      screen.queryByRole('button', { name: 'Move Alpha later in this shelf' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reorder products in Pantry' }));
    expect(screen.getByText(/drag, use arrows, then save/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Drag Alpha to reorder' })).toBeVisible();
    expect(reorderMock.mutateAsync).not.toHaveBeenCalled();
  });

  it('stages changes locally and sends one request with the final order only on Save', async () => {
    const user = userEvent.setup();
    const save = deferred<{ updated_count: number }>();
    reorderMock.mutateAsync.mockReturnValue(save.promise);
    renderRail();

    await user.click(screen.getByRole('button', { name: 'Reorder products in Pantry' }));
    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(reorderMock.mutateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(reorderMock.mutateAsync).toHaveBeenCalledTimes(1);
    expect(reorderMock.mutateAsync).toHaveBeenCalledWith({
      product_ids: ['product-b', 'product-c', 'product-a'],
    });
    await act(async () => save.resolve({ updated_count: 3 }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Save order' })).not.toBeInTheDocument(),
    );
    expect(shownOrder()).toEqual(['Bravo', 'Charlie', 'Alpha']);
    expect(reorderMock.bustCatalogue).toHaveBeenCalledTimes(1);
  });

  it('cancels to the original order with no request', async () => {
    const user = userEvent.setup();
    renderRail();

    await user.click(screen.getByRole('button', { name: 'Reorder products in Pantry' }));
    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(shownOrder()).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(reorderMock.mutateAsync).not.toHaveBeenCalled();
  });

  it('keeps the draft after a failed save and lets the admin retry', async () => {
    const user = userEvent.setup();
    const retry = deferred<{ updated_count: number }>();
    reorderMock.mutateAsync
      .mockRejectedValueOnce(new Error('Network unavailable'))
      .mockReturnValueOnce(retry.promise);
    renderRail();

    await user.click(screen.getByRole('button', { name: 'Reorder products in Pantry' }));
    await user.click(screen.getByRole('button', { name: 'Move Alpha later in this shelf' }));
    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);

    await user.click(screen.getByRole('button', { name: 'Save order' }));
    expect(reorderMock.mutateAsync).toHaveBeenCalledTimes(2);
    await act(async () => retry.resolve({ updated_count: 3 }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(shownOrder()).toEqual(['Bravo', 'Alpha', 'Charlie']);
  });

  it('does not expose reorder controls to shoppers', () => {
    renderRail(false);
    expect(screen.queryByRole('button', { name: /Reorder products/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Drag .* to reorder/ })).not.toBeInTheDocument();
  });
});
