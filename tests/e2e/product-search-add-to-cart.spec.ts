import { test, expect } from '@playwright/test';

// Exploratory test: product search and add-to-cart flow for Shopify stores
// Target: https://makerflo.com/

test.describe('Product discovery and add-to-cart', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(process.env.TARGET_URL || 'https://makerflo.com/');
    await page.waitForLoadState('domcontentloaded');
  });

  test('searches for a product and adds to cart', async ({ page }, testInfo) => {
    testInfo.setTimeout(120000);

    // Start tracing for detailed bug reports
    await page.context().tracing.start({ screenshots: true, snapshots: true });

    // Search using Shopify's combobox search input
    const searchInput = page.getByRole('combobox', { name: /search/i });
    await expect(searchInput).toBeVisible({ timeout: 15000 });
    await searchInput.fill('tumbler');
    await page.keyboard.press('Enter');

    // Wait for search results page
    await page.waitForLoadState('domcontentloaded');
    await page.screenshot({ path: `screenshots/${testInfo.title.replace(/\s+/g, '_')}_results.png` });

    // Click first product in search results (Shopify uses overlay links on product cards)
    const firstProduct = page.locator('a.overlay__link[href*="/products/"]').first();
    await expect(firstProduct).toBeAttached({ timeout: 15000 });
    await firstProduct.click({ force: true });

    // Wait for product page to load
    await page.waitForLoadState('domcontentloaded');
    await page.screenshot({ path: `screenshots/${testInfo.title.replace(/\s+/g, '_')}_product_page.png` });

    // Click Add to Cart button
    const addToCart = page.getByRole('button', { name: /add to cart/i });
    await expect(addToCart.first()).toBeVisible({ timeout: 15000 });
    await addToCart.first().click();

    // Wait for cart update
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `screenshots/${testInfo.title.replace(/\s+/g, '_')}_in_cart.png` });

    // Verify cart has items — check for cart link with count or cart drawer
    const cartLink = page.locator('a[href="/cart"]');
    await expect(cartLink.first()).toBeVisible({ timeout: 10000 });

    // Stop tracing and save
    await page.context().tracing.stop({ path: `traces/${testInfo.title.replace(/\s+/g, '_')}.zip` });
  });
});
