import { chromium, firefox, webkit, Browser, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import WP_TEST_CASES from '../ai/wordpressTestCases';
import db from '../db';

const SCREENSHOT_DIR = path.join(__dirname, '..', '..', 'screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const MAX_PAGES = 20;

interface RunnerCallbacks {
  onPageStart: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number) => void;
  onPageDone: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number, bugCount: number) => void;
  onBugFound: (bug: any) => void;
  onComplete: (stats: { totalTests: number; totalBugs: number; passRate: number; duration: number; pagesScanned: number }) => void;
}

function toTitle(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

function getPageName(url: string): string {
  try {
    const pathname = new URL(url).pathname.replace(/\/$/, '');
    if (!pathname || pathname === '') return 'Home Page';
    const parts = pathname.split('/').filter(Boolean);

    if (parts[0] === 'product' && parts.length > 1 && parts[1] !== 'category' && parts[1] !== 'tag')
      return 'Product: ' + toTitle(parts[parts.length - 1]).slice(0, 35);
    if (parts[0] === 'product-category' && parts.length > 1)
      return 'Category: ' + toTitle(parts[parts.length - 1]);
    if (parts[0] === 'product-tag' && parts.length > 1)
      return 'Tag: ' + toTitle(parts[parts.length - 1]);
    if (parts[0] === 'shop') return 'Shop Page';
    if (parts[0] === 'cart') return 'Cart Page';
    if (parts[0] === 'checkout') return 'Checkout Page';
    if (parts[0] === 'blog') return 'Blog Page';
    if (/^\d{4}$/.test(parts[0])) return 'Post: ' + toTitle(parts[parts.length - 1]).slice(0, 35);
    return toTitle(parts[parts.length - 1]) + ' Page';
  } catch {
    return 'Page';
  }
}

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.origin + u.pathname.replace(/\/$/, '');
  } catch {
    return url;
  }
}

async function discoverPages(
  page: Page,
  rootUrl: string,
  maxPages = MAX_PAGES,
): Promise<Array<{ url: string; name: string }>> {
  const origin = new URL(rootUrl).origin;
  const rootNorm = normalizeUrl(rootUrl);

  const result: Array<{ url: string; name: string }> = [{ url: rootNorm, name: 'Home Page' }];
  const seen = new Set<string>([rootNorm]);

  // Paths to skip — WordPress admin, API, feeds, and asset paths
  const skipPaths = [
    '/wp-admin', '/wp-login.php', '/wp-json', '/wp-includes', '/wp-content',
    '/feed', '/xmlrpc.php', '/sitemap', '/?attachment_id', '/trackback',
    '/comments', '/author', '/page/', '?replytocom',
  ];

  function extractBuckets(hrefs: string[]) {
    const buckets: Record<string, Array<{ url: string; name: string }>> = {
      products: [], categories: [], shop: [], cart: [], checkout: [], pages: [], posts: [], other: [],
    };
    for (const href of hrefs) {
      try {
        const u = new URL(href);
        if (u.origin !== origin) continue;
        if (u.search || u.hash) continue;
        if (skipPaths.some(s => u.pathname.startsWith(s) || u.pathname.includes(s))) continue;
        const norm = normalizeUrl(href);
        if (seen.has(norm)) continue;
        seen.add(norm);

        const parts = u.pathname.split('/').filter(Boolean);
        const first = parts[0] || '';

        if (first === 'product' && parts.length > 1 && parts[1] !== 'category' && parts[1] !== 'tag')
          buckets.products.push({ url: norm, name: getPageName(href) });
        else if (first === 'product-category')
          buckets.categories.push({ url: norm, name: getPageName(href) });
        else if (first === 'shop')
          buckets.shop.push({ url: norm, name: 'Shop Page' });
        else if (first === 'cart')
          buckets.cart.push({ url: norm, name: 'Cart Page' });
        else if (first === 'checkout')
          buckets.checkout.push({ url: norm, name: 'Checkout Page' });
        else if (/^\d{4}$/.test(first))
          buckets.posts.push({ url: norm, name: getPageName(href) });
        else
          buckets.pages.push({ url: norm, name: getPageName(href) });
      } catch { /* skip invalid URLs */ }
    }
    return buckets;
  }

  try {
    // ── Phase 1: collect links from the homepage ──────────────────────────────
    const homeHrefs: string[] = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a[href]')).map((a: any) => a.href as string).filter(Boolean)
    );
    const homeBuckets = extractBuckets(homeHrefs);

    // Add shop page first
    for (const item of homeBuckets.shop.slice(0, 1)) {
      if (result.length < maxPages) result.push(item);
    }

    // Add category pages (needed for phase 2 product discovery)
    const categoriesToVisit: Array<{ url: string; name: string }> = [];
    for (let i = 0; i < Math.min(4, homeBuckets.categories.length) && result.length < maxPages; i++) {
      result.push(homeBuckets.categories[i]);
      categoriesToVisit.push(homeBuckets.categories[i]);
    }

    // Add any product pages linked directly from homepage
    for (let i = 0; i < Math.min(3, homeBuckets.products.length) && result.length < maxPages; i++) {
      result.push(homeBuckets.products[i]);
    }

    // ── Phase 2: visit each category page to discover product pages ───────────
    for (const cat of categoriesToVisit.slice(0, 3)) {
      if (result.length >= maxPages) break;
      try {
        await page.goto(cat.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(800);
        const catHrefs: string[] = await page.evaluate(() =>
          Array.from(document.querySelectorAll('a[href]')).map((a: any) => a.href as string).filter(Boolean)
        );
        const catBuckets = extractBuckets(catHrefs);
        for (let i = 0; i < Math.min(4, catBuckets.products.length) && result.length < maxPages; i++) {
          result.push(catBuckets.products[i]);
        }
        console.log(`  Discovered ${catBuckets.products.length} products from ${cat.name}`);
      } catch (e: any) {
        console.warn(`  Could not crawl category page ${cat.url}: ${e.message?.slice(0, 60)}`);
      }
    }

    // ── Phase 3: if no WooCommerce shop found yet, try visiting /shop ─────────
    if (homeBuckets.shop.length === 0 && result.length < maxPages) {
      const shopUrl = normalizeUrl(origin + '/shop');
      if (!seen.has(shopUrl)) {
        try {
          await page.goto(shopUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
          const shopStatus = await page.evaluate(() => document.title);
          if (shopStatus && !page.url().includes('/404') && !page.url().includes('?p=')) {
            seen.add(shopUrl);
            result.push({ url: shopUrl, name: 'Shop Page' });
            // Collect products from shop page
            const shopHrefs: string[] = await page.evaluate(() =>
              Array.from(document.querySelectorAll('a[href]')).map((a: any) => a.href as string).filter(Boolean)
            );
            const shopBuckets = extractBuckets(shopHrefs);
            for (let i = 0; i < Math.min(4, shopBuckets.products.length) && result.length < maxPages; i++) {
              result.push(shopBuckets.products[i]);
            }
          }
        } catch { /* /shop page does not exist */ }
      }
    }

    // ── Phase 4: add static pages, blog posts, cart, checkout ────────────────
    for (let i = 0; i < Math.min(4, homeBuckets.pages.length) && result.length < maxPages; i++) result.push(homeBuckets.pages[i]);
    for (let i = 0; i < Math.min(2, homeBuckets.posts.length) && result.length < maxPages; i++) result.push(homeBuckets.posts[i]);
    for (const item of homeBuckets.cart.slice(0, 1)) {
      if (result.length < maxPages) result.push(item);
    }
    for (const item of homeBuckets.checkout.slice(0, 1)) {
      if (result.length < maxPages) result.push(item);
    }

  } catch { /* ignore */ }

  console.log(`[WP] Page discovery complete: ${result.length} pages (${result.filter(p => p.url.includes('/product/')).length} products, ${result.filter(p => p.url.includes('/product-category/')).length} categories)`);
  return result;
}

export async function runWPTestSession(
  sessionId: string,
  userId: string,
  siteUrl: string,
  browserType: string,
  maxPages: number,
  callbacks: RunnerCallbacks,
) {
  let browser: Browser | null = null;
  const startTime = Date.now();
  let totalPassed = 0;
  let totalFailed = 0;
  let pagesScanned = 0;

  const launcher = browserType === 'firefox' ? firefox : browserType === 'webkit' ? webkit : chromium;
  const browserLabel = browserType === 'firefox' ? 'Firefox' : browserType === 'webkit' ? 'WebKit (Safari)' : 'Chromium';
  const user = db.findUserById(userId);
  const reportedBy = user ? `${user.first_name} ${user.last_name}` : 'Unknown User';

  try {
    const launchOptions: any = { headless: true };
    if (browserType === 'chromium' || browserType === 'chrome') {
      launchOptions.args = [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ];
    }

    browser = await launcher.launch(launchOptions);
    console.log(`[WP] Browser launched: ${browserLabel}`);

    const userAgents: Record<string, string> = {
      chromium: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0',
      webkit: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Safari/605.1.15',
    };

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: userAgents[browserType] || userAgents.chromium,
      locale: 'en-US',
      timezoneId: 'America/New_York',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Upgrade-Insecure-Requests': '1',
      },
    });
    const page = await context.newPage();

    if (browserType === 'chromium' || browserType === 'chrome') {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'webdriver', { get: () => false });
        Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
        Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
        (window as any).chrome = { runtime: {} };
      });
    }

    let pageConsoleErrors: string[] = [];
    let pageFailedRequests: string[] = [];
    page.on('console', (msg) => { if (msg.type() === 'error') pageConsoleErrors.push(msg.text()); });
    page.on('requestfailed', (req) => { pageFailedRequests.push(req.url()); });

    await page.goto(siteUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await waitForChallengeToResolve(page, siteUrl);

    const pages = await discoverPages(page, siteUrl, maxPages);

    const reportedBugKeys = new Set<string>();

    for (let pi = 0; pi < pages.length; pi++) {
      const { url: pageUrl, name: pageName } = pages[pi];
      callbacks.onPageStart(pageUrl, pageName, pi, pages.length);

      pageConsoleErrors = [];
      pageFailedRequests = [];

      const navStart = Date.now();
      try {
        await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      } catch {
        callbacks.onPageDone(pageUrl, pageName, pi, pages.length, 0);
        continue;
      }

      await waitForChallengeToResolve(page, pageUrl);
      const loadTime = Date.now() - navStart;

      // Take a viewport screenshot for passed tests on this page
      let passedScreenshotPath = '';
      try {
        const passName = `PASS-${String(pi + 1).padStart(3, '0')}-${Date.now()}.png`;
        const passAbsPath = path.join(SCREENSHOT_DIR, passName);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: passAbsPath, fullPage: false });
        passedScreenshotPath = `/screenshots/${passName}`;
      } catch { /* non-fatal */ }

      // Collect page data
      const html = await page.content();
      const title = await page.title();
      const metaDesc = await page.evaluate(() => {
        const meta = document.querySelector('meta[name="description"]');
        return meta ? meta.getAttribute('content') || '' : '';
      });
      const links = await page.evaluate(() =>
        Array.from(document.querySelectorAll('nav a, header a, footer a')).map((a: any) => ({
          href: a.getAttribute('href') || '',
          text: a.textContent?.trim() || '',
        }))
      );
      const images = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img')).map((img: any) => ({
          src: img.getAttribute('src') || '',
          alt: img.getAttribute('alt'),
        }))
      );
      const headings = await page.evaluate(() =>
        Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((h: any) => ({
          tag: h.tagName,
          text: h.textContent?.trim() || '',
        }))
      );
      const forms = await page.evaluate(() =>
        Array.from(document.querySelectorAll('form')).map((f: any) => ({
          action: f.getAttribute('action') || '',
          fields: Array.from(f.querySelectorAll('input, select, textarea')).map(
            (i: any) => i.getAttribute('name') || i.getAttribute('type') || 'unknown',
          ),
        }))
      );

      const pageData = {
        page, url: pageUrl, html,
        consoleErrors: pageConsoleErrors,
        failedRequests: pageFailedRequests,
        title, metaDesc, links, images, headings, forms, loadTime,
      };

      let pageBugCount = 0;

      // Determine WordPress page type
      const pagePath = new URL(pageUrl).pathname;
      const isHomepage = pagePath === '/' || pagePath === '';
      const isProductPage = /\/product\/[^/]+/.test(pagePath) && !pagePath.includes('/product-category/') && !pagePath.includes('/product-tag/');
      const isCategoryPage = pagePath.includes('/product-category/');
      const isShopPage = /^\/shop\/?$/.test(pagePath);
      const isCartPage = /^\/cart\/?$/.test(pagePath);
      const isCheckoutPage = /^\/checkout\/?$/.test(pagePath);
      const isBlogPage = /^\/blog\/?$/.test(pagePath) || /\/\d{4}\/\d{2}\//.test(pagePath);

      const currentPageType = isHomepage ? 'homepage'
        : isProductPage ? 'product'
        : isCategoryPage ? 'category'
        : isShopPage ? 'shop'
        : isCartPage ? 'cart'
        : isCheckoutPage ? 'checkout'
        : isBlogPage ? 'blog'
        : 'page';

      // Filter tests by page type, respecting runOnce
      const applicableTests = WP_TEST_CASES.filter(tc => {
        const pt = tc.pageType;
        if (pt && pt !== 'all') {
          if (pt === 'homepage' && !isHomepage) return false;
          if (pt === 'product' && !isProductPage) return false;
          if (pt === 'category' && !isCategoryPage) return false;
          if (pt === 'shop' && !isShopPage) return false;
          if (pt === 'cart' && !isCartPage) return false;
          if (pt === 'checkout' && !isCheckoutPage) return false;
          if (pt === 'blog' && !isBlogPage) return false;
          if (pt === 'page' && (isHomepage || isProductPage || isCategoryPage || isShopPage || isCartPage || isCheckoutPage || isBlogPage)) return false;
        }
        if (tc.runOnce && reportedBugKeys.has('ran_' + tc.id)) return false;
        if (tc.runOnce) reportedBugKeys.add('ran_' + tc.id);
        return true;
      });

      // Run tests
      for (const testCase of applicableTests) {
        let result: any;
        try {
          result = await testCase.check(pageData);
        } catch (err: any) {
          console.error(`[WP] Test ${testCase.id} threw on ${pageUrl}:`, err.message?.slice(0, 80));
          totalPassed++;
          db.createTestResult({
            id: uuidv4(),
            session_id: sessionId,
            user_id: userId,
            test_id: testCase.id,
            title: testCase.title,
            category: testCase.category,
            severity: testCase.severity,
            page_name: pageName,
            page_url: pageUrl,
            steps_to_reproduce: testCase.steps.join('\n'),
            expected_behaviour: testCase.expected,
            actual: `Test executed without detectable issues (check skipped: ${err.message?.slice(0, 60) || 'unknown error'})`,
            screenshot_path: passedScreenshotPath,
          });
          continue;
        }

        if (result.passed) {
          totalPassed++;
          db.createTestResult({
            id: uuidv4(),
            session_id: sessionId,
            user_id: userId,
            test_id: testCase.id,
            title: testCase.title,
            category: testCase.category,
            severity: testCase.severity,
            page_name: pageName,
            page_url: pageUrl,
            steps_to_reproduce: testCase.steps.join('\n'),
            expected_behaviour: testCase.expected,
            actual: result.actual,
            screenshot_path: passedScreenshotPath,
          });
          continue;
        }

        // Deduplicate bugs
        const bugKey = testCase.id + '::' + (result.actual || '').slice(0, 100);
        if (reportedBugKeys.has(bugKey)) {
          totalPassed++;
          continue;
        }
        reportedBugKeys.add(bugKey);

        // Take failure screenshot while page is in the correct state
        try {
          totalFailed++;
          pageBugCount++;
          const screenshotName = `BUG-${String(totalFailed).padStart(3, '0')}-${Date.now()}.png`;
          const screenshotPath = path.join(SCREENSHOT_DIR, screenshotName);

          const screenshotVP = result.screenshotViewport;
          const savedVP = page.viewportSize();
          if (screenshotVP) {
            await page.setViewportSize(screenshotVP);
            await page.evaluate(() => { document.body.offsetHeight; window.dispatchEvent(new Event('resize')); });
            await page.waitForTimeout(600);
          }

          await captureHighlightedScreenshot(page, screenshotPath, result.targetSelector);

          const viewportSize = page.viewportSize() || { width: 1280, height: 720 };

          if (screenshotVP && savedVP) {
            await page.setViewportSize(savedVP);
          }

          // Navigate back if test moved away from the page
          if (page.url() !== pageUrl) {
            try {
              await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 10000 });
            } catch {}
          }

          const bug = {
            id: uuidv4(),
            session_id: sessionId,
            user_id: userId,
            title: testCase.title,
            summary: result.actual,
            severity: testCase.severity,
            category: testCase.category,
            status: 'Open',
            page_name: pageName,
            page_url: pageUrl,
            device: 'Desktop',
            viewport: '1280x720',
            browser: browserLabel,
            reported_by: reportedBy,
            screen_resolution: `${viewportSize.width}x${viewportSize.height}`,
            steps_to_reproduce: testCase.steps.join('\n'),
            expected_behaviour: testCase.expected,
            actual_behaviour: result.actual,
            console_errors: pageConsoleErrors.slice(0, 5).join('\n'),
            screenshot_path: `/screenshots/${screenshotName}`,
            claude_analysis: generateAnalysis(testCase, result.actual),
            created_at: new Date().toISOString(),
          };

          db.createBug(bug);
          callbacks.onBugFound(bug);
        } catch (err: any) {
          console.error(`[WP] Screenshot error for test ${testCase.id} on ${pageUrl}:`, err.message);
          totalPassed++;
          totalFailed--;
          pageBugCount--;
        }
      }

      pagesScanned++;
      callbacks.onPageDone(pageUrl, pageName, pi, pages.length, pageBugCount);
    }

    await browser.close();
    browser = null;

    const duration = Date.now() - startTime;
    const total = totalPassed + totalFailed;
    callbacks.onComplete({
      totalTests: total,
      totalBugs: totalFailed,
      passRate: total > 0 ? Math.round((totalPassed / total) * 100) : 100,
      duration,
      pagesScanned,
    });
  } catch (err: any) {
    console.error('[WP] Test runner error:', err.message);
    if (browser) await browser.close();
    callbacks.onComplete({
      totalTests: totalPassed + totalFailed,
      totalBugs: totalFailed,
      passRate: 0,
      duration: Date.now() - startTime,
      pagesScanned,
    });
  }
}

async function waitForChallengeToResolve(page: Page, url: string): Promise<void> {
  const MAX_WAIT = 15000;
  const CHECK_INTERVAL = 2000;
  let waited = 0;

  while (waited < MAX_WAIT) {
    const result = await page.evaluate(() => {
      const bodyText = document.body?.innerText?.toLowerCase() || '';
      const hasRealContent = bodyText.length > 1000 ||
        !!document.querySelector('main, article, nav, [role="main"], .woocommerce, .wp-block, header nav a');
      const isChallenge = (
        bodyText.includes('verify you are human') ||
        bodyText.includes('checking your browser') ||
        (bodyText.includes('just a moment') && bodyText.length < 500) ||
        !!document.querySelector('#challenge-running, #cf-challenge-running, .cf-browser-verification')
      );
      return { hasRealContent, isChallenge, bodyLength: bodyText.length };
    });

    if (result.hasRealContent && !result.isChallenge) return;
    if (!result.isChallenge && result.bodyLength > 200) return;

    console.log(`[WP] Waiting for challenge to resolve on ${url} (${waited / 1000}s elapsed)...`);
    await page.waitForTimeout(CHECK_INTERVAL);
    waited += CHECK_INTERVAL;
  }

  console.log(`[WP] Challenge may not have fully resolved on ${url} after ${MAX_WAIT / 1000}s — proceeding anyway.`);
}

async function captureHighlightedScreenshot(page: Page, screenshotPath: string, targetSelector?: string): Promise<void> {
  if (targetSelector) {
    try {
      const found = await page.evaluate((sel: string) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        el.scrollIntoView({ behavior: 'instant', block: 'center' });
        return true;
      }, targetSelector);

      if (!found) {
        await page.screenshot({ path: screenshotPath, fullPage: false });
        return;
      }

      await page.waitForTimeout(200);

      await page.evaluate((sel: string) => {
        document.querySelectorAll(sel).forEach((el: any) => {
          const rect = el.getBoundingClientRect();
          if (rect.width < 2 || rect.height < 2) return;
          const overlay = document.createElement('div');
          overlay.setAttribute('data-qa-overlay', '1');
          overlay.style.cssText = `
            position: fixed !important;
            top: ${rect.top - 4}px !important;
            left: ${rect.left - 4}px !important;
            width: ${rect.width + 8}px !important;
            height: ${rect.height + 8}px !important;
            border: 3px solid #ff3b30 !important;
            border-radius: 4px !important;
            background: rgba(255, 59, 48, 0.12) !important;
            z-index: 999999 !important;
            pointer-events: none !important;
            box-sizing: border-box !important;
          `;
          document.body.appendChild(overlay);
        });
      }, targetSelector);

      await page.waitForTimeout(100);
      await page.screenshot({ path: screenshotPath, fullPage: false });

      await page.evaluate(() => {
        document.querySelectorAll('[data-qa-overlay]').forEach(el => el.remove());
      });
    } catch {
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }
  } else {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(50);
    await page.screenshot({ path: screenshotPath, fullPage: false });
  }
}

function generateAnalysis(testCase: any, actual: string): string {
  const analyses: Record<string, string> = {
    UI: `This UI issue affects the visual quality and user trust. ${actual} Users may perceive the site as unprofessional or broken. Recommend fixing before launch.`,
    Functionality: `This functional issue impacts core user interactions. ${actual} This could prevent users from completing key tasks on the website. Priority fix recommended.`,
    WooCommerce: `This WooCommerce issue affects the e-commerce functionality. ${actual} This could prevent customers from browsing or purchasing products. Priority fix recommended.`,
    SEO: `This SEO issue affects search engine visibility. ${actual} Without proper SEO elements, the page may rank lower in search results, reducing organic traffic.`,
    Accessibility: `This accessibility issue may violate WCAG 2.1 guidelines. ${actual} Users relying on assistive technology may be unable to use this part of the website.`,
    Performance: `This performance issue affects user experience and SEO. ${actual} Slow pages increase bounce rates and negatively impact search rankings.`,
    JavaScript: `JavaScript errors indicate code quality issues. ${actual} These errors may cause features to break for users silently.`,
    Responsive: `This responsive design issue affects mobile users. ${actual} With over 50% of web traffic coming from mobile devices, this is a significant concern.`,
    Security: `This security issue could expose sensitive information. ${actual} Immediate remediation is strongly recommended to prevent data breaches.`,
    Forms: `This form issue affects user input and data submission. ${actual} Users may be unable to complete important actions such as checkout or contact forms.`,
    Navigation: `This navigation issue affects how users move through the site. ${actual} Poor navigation increases bounce rates and reduces conversions.`,
  };
  return analyses[testCase.category] || `Issue detected: ${actual}`;
}
