import { expect, test, type Page, type Route } from '@playwright/test';

const ids = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
];
const category = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  name: 'Pantry',
  slug: 'pantry',
  emoji: '🥫',
  image_url: null,
  description: null,
  sort_order: 0,
  parent_id: null,
};

function makeProduct(id: string, name: string, slug: string) {
  return {
    id,
    name,
    slug,
    category_slug: 'pantry',
    category_name: 'Pantry',
    brand_name: 'MSG',
    unit_label: '1 pack',
    mrp_paise: 12000,
    price_paise: 10000,
    discount_percent: 17,
    image_url: null,
    rating: 4.5,
    stock: 10,
    in_stock: true,
    tags: [],
    has_variants: false,
  };
}

const initialProducts = [
  makeProduct(ids[0]!, 'Alpha Rice', 'alpha-rice'),
  makeProduct(ids[1]!, 'Bravo Dal', 'bravo-dal'),
  makeProduct(ids[2]!, 'Charlie Oil', 'charlie-oil'),
];

type ReorderState = { saves: { product_ids: string[] }[] };
const states = new WeakMap<Page, ReorderState>();

async function setupAuthenticatedAdmin(page: Page) {
  await page.addInitScript(() => {
    const now = Math.floor(Date.now() / 1000);
    localStorage.setItem(
      'msg-store-auth',
      JSON.stringify({
        access_token: 'test-access-token',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'test-refresh-token',
        user: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          aud: 'authenticated',
          role: 'authenticated',
          email: 'admin@example.test',
          email_confirmed_at: new Date().toISOString(),
          app_metadata: { provider: 'email', providers: ['email'] },
          user_metadata: {},
          identities: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      }),
    );
  });

  await page.route(/\/api\/v1\/.*/, async (route) => route.fulfill({ json: {} }));
  await page.route(/\/api\/v1\/config$/, (route) =>
    route.fulfill({
      json: {
        environment: 'test',
        store_name: 'Tripat Store',
        store_phone: '+91 87089-73386',
        store_address: 'Gurugram',
        store_maps_url: '',
        feedback_email: 'store@example.test',
        phone_otp_enabled: false,
        turnstile_enabled: false,
        supabase_url: 'https://test-project.supabase.co',
        supabase_anon_key: 'public-test-anon-key',
        vapid_public_key: '',
      },
    }),
  );
  await page.route(/\/api\/v1\/me$/, (route) =>
    route.fulfill({
      json: {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        name: 'Test Admin',
        email: 'admin@example.test',
        phone: '+918708973386',
        role: 'admin',
        referral_code: 'TESTADMIN',
        lifetime_spend_paise: 0,
        loyalty_tier: 'none',
        notification_prefs: {},
        has_phone: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    }),
  );
  await page.route(/\/healthz$/, (route) => route.fulfill({ json: { status: 'ok' } }));

  let savedProducts = [...initialProducts];
  const state: ReorderState = { saves: [] };
  states.set(page, state);
  await page.route(/\/api\/v1\/home$/, (route) =>
    route.fulfill({
      json: {
        categories: [],
        rails: [{ category, products: savedProducts }],
      },
    }),
  );
  await page.route(/\/api\/v1\/admin\/catalogue\/products\/order$/, async (route: Route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as { product_ids: string[] };
      state.saves.push(body);
      savedProducts = body.product_ids.map(
        (id) => initialProducts.find((product) => product.id === id)!,
      );
      await route.fulfill({ json: { updated_count: body.product_ids.length } });
      return;
    }
    await route.fulfill({ json: {} });
  });
  return state;
}

async function cardNames(page: Page) {
  return page.getByTestId('product-card').locator('h3').allTextContents();
}

async function checkNoHorizontalPageOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth - dimensions.viewport).toBeLessThanOrEqual(1);
}

test.describe('admin home shelf reorder mode', () => {
  test.beforeEach(async ({ page }) => {
    await setupAuthenticatedAdmin(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Pantry/ })).toBeVisible();
  });

  test('entering mode is request-free and shopper card actions are replaced by reorder controls', async ({
    page,
  }) => {
    const state = states.get(page)!;
    let writes = 0;
    page.on('request', (request) => {
      if (request.url().includes('/admin/catalogue/products/order')) writes += 1;
    });
    await page.getByRole('button', { name: /Reorder products in .*Pantry/ }).click();
    await expect(page.getByRole('button', { name: 'Save order' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Drag Alpha Rice to reorder' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Add .* to cart/i })).toHaveCount(0);
    expect(writes).toBe(0);
    expect(state.saves).toHaveLength(0);
  });

  test('pointer drag is local until one save, and the saved order survives reload', async ({
    page,
  }) => {
    const state = states.get(page)!;
    await page.getByRole('button', { name: /Reorder products in .*Pantry/ }).click();
    expect(await cardNames(page)).toEqual(['Alpha Rice', 'Bravo Dal', 'Charlie Oil']);

    const source = page.getByRole('button', { name: 'Drag Alpha Rice to reorder' });
    const targetCard = page.getByTestId('product-card').filter({ hasText: 'Bravo Dal' });
    const sourceBox = await source.boundingBox();
    const targetBox = await targetCard.boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();
    await page.mouse.move(
      sourceBox!.x + sourceBox!.width / 2,
      sourceBox!.y + sourceBox!.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      targetBox!.x + targetBox!.width / 2,
      targetBox!.y + targetBox!.height / 2,
      { steps: 12 },
    );
    await page.mouse.up();

    await expect.poll(() => cardNames(page)).toEqual(['Bravo Dal', 'Alpha Rice', 'Charlie Oil']);
    expect(state.saves).toHaveLength(0);
    await checkNoHorizontalPageOverflow(page);

    await page.getByRole('button', { name: 'Save order' }).click();
    await expect.poll(() => state.saves).toHaveLength(1);
    expect(state.saves[0]?.product_ids).toEqual([ids[1], ids[0], ids[2]]);
    await expect(page.getByRole('button', { name: /Reorder products in .*Pantry/ })).toBeVisible();
    expect(await cardNames(page)).toEqual(['Bravo Dal', 'Alpha Rice', 'Charlie Oil']);

    await page.reload();
    await expect(page.getByRole('heading', { name: /Pantry/ })).toBeVisible();
    expect(await cardNames(page)).toEqual(['Bravo Dal', 'Alpha Rice', 'Charlie Oil']);
  });

  test('Cancel restores the original order and sends no write', async ({ page }) => {
    const state = states.get(page)!;
    await page.getByRole('button', { name: /Reorder products in .*Pantry/ }).click();
    await page.getByRole('button', { name: 'Move Alpha Rice later in this shelf' }).click();
    expect(await cardNames(page)).toEqual(['Bravo Dal', 'Alpha Rice', 'Charlie Oil']);
    await page.getByRole('button', { name: 'Cancel' }).click();
    expect(await cardNames(page)).toEqual(['Alpha Rice', 'Bravo Dal', 'Charlie Oil']);
    expect(state.saves).toHaveLength(0);
  });

  test('normal and active modes have no page overflow at the target viewport', async ({ page }) => {
    await checkNoHorizontalPageOverflow(page);
    await page.getByRole('button', { name: /Reorder products in .*Pantry/ }).click();
    await checkNoHorizontalPageOverflow(page);
  });
});
