import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CartBar } from '@/components/cart/CartBar';
import { CART_STORAGE_KEY } from '@/features/cart/storage';
import { renderWithProviders } from '@/test/render';

const cart = {
  lines: [
    {
      productId: '11111111-1111-1111-1111-111111111111',
      variantId: null,
      slug: 'atta',
      name: 'Atta',
      unitLabel: '1 kg',
      variantLabel: '',
      imageUrl: null,
      pricePaise: 1000,
      maxQuantity: 5,
      quantity: 1,
    },
  ],
};

beforeEach(() => {
  window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const data = url.includes('/api/v1/config')
        ? {
            environment: 'test',
            store_name: 'Tripat Store',
            store_phone: '',
            store_address: '',
            store_maps_url: '',
            feedback_email: '',
            phone_otp_enabled: false,
            turnstile_enabled: false,
            supabase_url: '',
            supabase_anon_key: '',
            vapid_public_key: '',
          }
        : {
            total_paise: 1500,
            item_count: 1,
            can_checkout: false,
            lines: [],
            subtotal_paise: 1500,
            delivery_fee_paise: 0,
            discount_paise: 0,
            wallet_applied_paise: 0,
            blocking_issues: [],
          };
      return new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
});

describe('CartBar', () => {
  it('offers a place-order action to the cart with the quoted net total', async () => {
    renderWithProviders(<CartBar />);

    const action = await screen.findByRole('link', { name: /place order: 1 item, net ₹15/i });
    expect(action).toHaveAttribute('href', '/cart');
    expect(action).toHaveTextContent('Place order');
    expect(action).toHaveTextContent('₹15');
  });
});
