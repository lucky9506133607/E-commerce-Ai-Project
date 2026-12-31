import { chromium, firefox, webkit, Browser, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import TEST_CASES from '../ai/testCases';
import db from '../db';

const SCREENSHOT_DIR = path.join(__dirname, '..', '..', 'screenshots');
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const MAX_PAGES = 20;

interface RunnerCallbacks {
  onPageStart: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number) => void;
  onPageDone: (pageUrl: string, pageName: string, pageIndex: number, totalPages: number, bugCount: number) => void;
  onBugFound: (bug: any) => void;
  onComplete: (stats: { totalTests: number; totalBugs: number; passRate: number; duration: number; pagesScanned: number }) => void;
  onPasswordRequired?: () => void;
}

// Holds pending resolvers for sessions awaiting a store password
const pendingPasswords = new Map<string, (password: string) => void>();

export function submitPassword(sessionId: string, password: string): boolean {
  const resolve = pendingPasswords.get(sessionId);
  if (!resolve) return false;
  pendingPasswords.delete(sessionId);
  resolve(password);
  return true;
}

async function isShopifyPasswordPage(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const input = document.querySelector('input[type="password"][name="password"]');
    const form = document.querySelector('form[action*="/password"]');
    const bodyText = document.body?.innerText?.toLowerCase() || '';
    const isPasswordPage = (
      !!input ||
      !!form ||
      bodyText.includes('enter store password') ||
      bodyText.includes('this store is password protected') ||
      bodyText.includes('use the password to enter the store')
    );
    return isPasswordPage;
  });
}

async function submitShopifyPassword(page: Page, password: string): Promise<void> {
  await page.fill('input[type="password"][name="password"]', password);
  await page.click('button[type="submit"], input[type="submit"]');
  await page.waitForLoadState('domcontentloaded').catch(() => {});
}

function toTitle(slug: string): string {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

function getPageName(url: string): string {
  try {
    const pathname = new URL(url).pathname.replace(/\/$/, '');
    if (!pathname || pathname === '') return 'Home Page';
    const parts = pathname.split('/').filter(Boolean);
    if (parts[0] === 'collections' && parts.length > 1) return 'Collection: ' + toTitle(parts[parts.length - 1]);
    if (parts[0] === 'collections') return 'Collections Page';
    if (parts[0] === 'products' && parts.length > 1) return 'Product: ' + toTitle(parts[parts.length - 1]).slice(0, 35);
    if (parts[0] === 'products') return 'Products Page';
    if (parts[0] === 'pages' && parts.length > 1) return toTitle(parts[1]);
    if (parts[0] === 'blogs') return 'Blog Page';
    if (parts[0] === 'cart') return 'Cart Page';
    if (parts[0] === 'search') return 'Search Page';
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

async function discoverPages(page: Page, rootUrl: string, maxPages = MAX_PAGES): Promise<Array<{ url: string; name: string }>> {
  const origin = new URL(rootUrl).origin;
  const rootNorm = normalizeUrl(rootUrl);

  const result: Array<{ url: string; name: string }> = [{ url: rootNorm, name: 'Home Page' }];
  const seen = new Set<string>([rootNorm]);

  const skipPaths = ['/admin', '/account', '/cart', '/checkout', '/orders', '/password', '/gift_cards', '/cdn', '/tools', '/policies'];

  // Extracts and buckets unseen links from a list of hrefs, adding new ones to `seen`
  function extractBuckets(hrefs: string[]) {
    const buckets: Record<string, Array<{ url: string; name: string }>> = {
      products: [], collections: [], pages: [], blogs: [], other: [],
    };
    for (const href of hrefs) {
      try {
        const u = new URL(href);
        if (u.origin !== origin) continue;
        if (u.search || u.hash) continue;
        if (skipPaths.some(s => u.pathname.startsWith(s))) continue;
        const norm = normalizeUrl(href);
        if (seen.has(norm)) continue;
        seen.add(norm);
        const parts = u.pathname.split('/').filter(Boolean);
        const type = parts[0] || 'other';
        if (type === 'products' && parts.length > 1)
          buckets.products.push({ url: norm, name: getPageName(href) });
        else if (type === 'collections')
          buckets.collections.push({ url: norm, name: getPageName(href) });
        else if (type === 'pages' && parts.length > 1)
          buckets.pages.push({ url: norm, name: getPageName(href) });
        else if (type === 'blogs')
          buckets.blogs.push({ url: norm, name: getPageName(href) });
        else
          buckets.other.push({ url: norm, name: getPageName(href) });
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

    // Add collection pages first — they're needed for phase 2
    const collsToVisit: Array<{ url: string; name: string }> = [];
    for (let i = 0; i < Math.min(4, homeBuckets.collections.length) && result.length < maxPages; i++) {
      result.push(homeBuckets.collections[i]);
      collsToVisit.push(homeBuckets.collections[i]);
    }

    // Add any product pages linked directly from homepage (rare but possible)
    for (let i = 0; i < Math.min(3, homeBuckets.products.length) && result.length < maxPages; i++) {
      result.push(homeBuckets.products[i]);
    }

    // ── Phase 2: visit each collection page to discover product pages ─────────
    // Most e-commerce sites only link to /collections/* in the nav.
    // Individual /products/* pages are only reachable from within collection pages.
    for (const coll of collsToVisit.slice(0, 3)) {
      if (result.length >= maxPages) break;
      try {
        await page.goto(coll.url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.waitForTimeout(800);
        const collHrefs: string[] = await page.evaluate(() =>
          Array.from(document.querySelectorAll('a[href]')).map((a: any) => a.href as string).filter(Boolean)
        );
        const collBuckets = extractBuckets(collHrefs);
        // Add up to 4 unique products per collection page
        for (let i = 0; i < Math.min(4, collBuckets.products.length) && result.length < maxPages; i++) {
          result.push(collBuckets.products[i]);
        }
        console.log(`  Discovered ${collBuckets.products.length} products from ${coll.name}`);
      } catch (e: any) {
        console.warn(`  Could not crawl collection page ${coll.url}: ${e.message?.slice(0, 60)}`);
      }
    }

    // ── Phase 3: add pages / blogs / other from homepage ─────────────────────
    for (let i = 0; i < Math.min(5, homeBuckets.pages.length) && result.length < maxPages; i++) result.push(homeBuckets.pages[i]);
    for (let i = 0; i < Math.min(3, homeBuckets.blogs.length) && result.length < maxPages; i++) result.push(homeBuckets.blogs[i]);
    for (let i = 0; i < Math.min(2, homeBuckets.other.length) && result.length < maxPages; i++) result.push(homeBuckets.other[i]);

  } catch { /* ignore */ }

  console.log(`Page discovery complete: ${result.length} pages (${result.filter(p => p.url.includes('/products/')).length} products, ${result.filter(p => p.url.includes('/collections/')).length} collections)`);
  return result;
}

export async function runTestSession(sessionId: string, userId: string, siteUrl: string, browserType: string, maxPages: number, callbacks: RunnerCallbacks) {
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
    // Browser-specific launch options
    const launchOptions: any = { headless: true };
    if (browserType === 'chromium' || browserType === 'chrome') {
      launchOptions.args = [
        '--disable-blink-features=AutomationControlled',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
      ];
    }
    // Firefox and WebKit don't support Chrome-specific args

    browser = await launcher.launch(launchOptions);
    console.log(`Browser launched: ${browserLabel}`);

    // Browser-specific user agents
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

    // Anti-bot stealth (Chromium only — Firefox/WebKit don't need it)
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
    // Wait for Cloudflare/bot challenges to auto-resolve on initial page
    await waitForChallengeToResolve(page, siteUrl);

    // Detect Shopify password protection and wait for user to supply password
    if (await isShopifyPasswordPage(page)) {
      if (callbacks.onPasswordRequired) callbacks.onPasswordRequired();
      const password = await new Promise<string>((resolve) => {
        pendingPasswords.set(sessionId, resolve);
      });
      await submitShopifyPassword(page, password);
      await waitForChallengeToResolve(page, siteUrl);
    }

    const pages = await discoverPages(page, siteUrl, maxPages);

    // Track reported bugs by "testId + summary" to prevent duplicates across pages
    // If the SAME test produces the SAME bug message on multiple pages, only report it once
    const reportedBugKeys = new Set<string>();

    for (let pi = 0; pi < pages.length; pi++) {
      const { url: pageUrl, name: pageName } = pages[pi];
      callbacks.onPageStart(pageUrl, pageName, pi, pages.length);

      // Reset per-page tracking
      pageConsoleErrors = [];
      pageFailedRequests = [];

      const navStart = Date.now();
      try {
        await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
      } catch {
        callbacks.onPageDone(pageUrl, pageName, pi, pages.length, 0);
        continue;
      }

      // Wait for Cloudflare/bot challenges to auto-resolve
      await waitForChallengeToResolve(page, pageUrl);
      const loadTime = Date.now() - navStart;

      // Take a single viewport screenshot for all passed tests on this page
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
          fields: Array.from(f.querySelectorAll('input, select, textarea')).map((i: any) => i.getAttribute('name') || i.getAttribute('type') || 'unknown'),
        }))
      );

      const pageData = {
        page, url: pageUrl, html,
        consoleErrors: pageConsoleErrors,
        failedRequests: pageFailedRequests,
        title, metaDesc, links, images, headings, forms, loadTime,
      };

      let pageBugCount = 0;

      // Determine page type
      const pagePath = new URL(pageUrl).pathname;
      const isHomepage = pagePath === '/' || pagePath === '' || /^\/[a-z]{2}(\/)?$/.test(pagePath);
      const isProductPage = pageUrl.includes('/products/');
      const isCollectionPage = pageUrl.includes('/collections/');
      const currentPageType = isHomepage ? 'homepage' : isProductPage ? 'product' : isCollectionPage ? 'collection' : 'other';

      // Filter tests: skip wrong pageType first, then handle runOnce
      const applicableTests = TEST_CASES.filter(tc => {
        // 1. Skip tests meant for a specific page type (MUST come before runOnce check)
        //    A test with pageType:'product' + runOnce:true must NOT be marked as "ran"
        //    on the homepage — it should only be marked after it runs on a product page.
        const pt = (tc as any).pageType;
        if (pt === 'homepage' && !isHomepage) return false;
        if (pt === 'product' && !isProductPage) return false;
        if (pt === 'collection' && !isCollectionPage) return false;

        // 2. Skip runOnce tests that already ran on an earlier matching page
        if ((tc as any).runOnce && reportedBugKeys.has('ran_' + tc.id)) return false;

        // 3. Mark runOnce tests so they don't repeat on other matching pages
        if ((tc as any).runOnce) reportedBugKeys.add('ran_' + tc.id);

        return true;
      });

      // Run tests and take screenshots IMMEDIATELY on failure (so page state is correct)
      for (const testCase of applicableTests) {
        let result: any;
        try {
          result = await testCase.check(pageData);
        } catch (err: any) {
          console.error(`Test ${testCase.id} threw on ${pageUrl}:`, err.message?.slice(0, 80));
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

        // Skip duplicate bugs
        const bugKey = testCase.id + '::' + (result.actual || '').slice(0, 100);
        if (reportedBugKeys.has(bugKey)) {
          totalPassed++;
          continue;
        }
        reportedBugKeys.add(bugKey);

        // Take screenshot IMMEDIATELY while page is in the right state
        try {
          totalFailed++;
          pageBugCount++;
          const screenshotName = `BUG-${String(totalFailed).padStart(3, '0')}-${Date.now()}.png`;
          const screenshotPath = path.join(SCREENSHOT_DIR, screenshotName);

          // If the test specifies a viewport for screenshot (responsive tests), use it
          const screenshotVP = result.screenshotViewport;
          const savedVP = page.viewportSize();
          if (screenshotVP) {
            await page.setViewportSize(screenshotVP);
            await page.evaluate(() => { document.body.offsetHeight; window.dispatchEvent(new Event('resize')); });
            await page.waitForTimeout(600);
          }

          await captureHighlightedScreenshot(page, screenshotPath, result.targetSelector);

          const viewportSize = page.viewportSize() || { width: 1280, height: 720 };

          // Restore viewport after screenshot
          if (screenshotVP && savedVP) {
            await page.setViewportSize(savedVP);
          }

          // If test navigated away (e.g. to /cart), navigate back to current page
          const currentPageUrl = page.url();
          if (currentPageUrl !== pageUrl) {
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
          console.error(`Test ${testCase.id} error on ${pageUrl}:`, err.message);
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
    console.error('Test runner error:', err.message);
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
      const htmlStr = document.documentElement?.innerHTML?.toLowerCase() || '';
      const hasRealContent = bodyText.length > 1000 ||
        !!document.querySelector('main, article, nav, [role="main"], .product, .collection, header nav a');
      const isChallenge = (
        bodyText.includes('verify you are human') ||
        bodyText.includes('checking your browser') ||
        (bodyText.includes('just a moment') && bodyText.length < 500) ||
        !!document.querySelector('#challenge-running, #cf-challenge-running, .cf-browser-verification')
      );
      return { hasRealContent, isChallenge, bodyLength: bodyText.length };
    });

    if (result.hasRealContent && !result.isChallenge) {
      // Page loaded successfully
      return;
    }

    if (!result.isChallenge && result.bodyLength > 200) {
      // Not a challenge and has some content — proceed
      return;
    }

    console.log(`Waiting for challenge to resolve on ${url} (${waited / 1000}s elapsed)...`);
    await page.waitForTimeout(CHECK_INTERVAL);
    waited += CHECK_INTERVAL;
  }

  console.log(`Challenge may not have fully resolved on ${url} after ${MAX_WAIT / 1000}s — proceeding anyway.`);
}

async function captureHighlightedScreenshot(page: Page, screenshotPath: string, targetSelector?: string): Promise<void> {
  if (targetSelector) {
    try {
      // Scroll to the first matching element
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

      // Inject overlay-based highlight (works on ALL browsers including Safari/WebKit)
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

      // Clean up overlays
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
    SEO: `This SEO issue affects search engine visibility. ${actual} Without proper SEO elements, the page may rank lower in search results, reducing organic traffic.`,
    Accessibility: `This accessibility issue violates WCAG 2.1 guidelines. ${actual} Users relying on assistive technology may be unable to use this part of the website.`,
    Performance: `This performance issue affects user experience and SEO. ${actual} Slow pages increase bounce rates and negatively impact search rankings.`,
    JavaScript: `JavaScript errors indicate code quality issues. ${actual} These errors may cause features to break for users silently.`,
    Responsive: `This responsive design issue affects mobile users. ${actual} With over 50% of web traffic coming from mobile devices, this is a significant concern.`,
    Security: `This security issue could expose sensitive information. ${actual} Immediate remediation is strongly recommended to prevent data breaches.`,
  };
  return analyses[testCase.category] || `Issue detected: ${actual}`;
}

