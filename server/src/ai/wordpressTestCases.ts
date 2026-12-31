export interface WPTestCase {
  id: number;
  title: string;
  category:
    | 'UI'
    | 'Functionality'
    | 'Responsive'
    | 'Performance'
    | 'Forms'
    | 'Navigation'
    | 'JavaScript'
    | 'Security'
    | 'SEO'
    | 'Accessibility'
    | 'WooCommerce';
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  steps: string[];
  expected: string;
  pageType?:
    | 'homepage'
    | 'product'
    | 'shop'
    | 'category'
    | 'cart'
    | 'checkout'
    | 'blog'
    | 'page'
    | 'all';
  runOnce?: boolean;
  check: (params: {
    page: any;
    url: string;
    html: string;
    consoleErrors: string[];
    failedRequests: string[];
    title: string;
    metaDesc: string;
    links: { href: string; text: string; status?: number }[];
    images: { src: string; alt: string }[];
    headings: { tag: string; text: string }[];
    forms: { action: string; fields: string[] }[];
    loadTime: number;
  }) => Promise<{
    passed: boolean;
    actual: string;
    pageName: string;
    pageUrl: string;
    targetSelector?: string;
    screenshotViewport?: { width: number; height: number };
  }>;
}

const WP_TEST_CASES: WPTestCase[] = [

  // ═══════════════════════════════════════════════════════════
  // TC_01 — No PHP/JS Errors or Deprecation Warnings
  // ═══════════════════════════════════════════════════════════
  {
    id: 1,
    title: 'TC_01: Verify No PHP/JS Errors or Deprecation Warnings in Console',
    category: 'JavaScript',
    severity: 'High',
    pageType: 'all',
    steps: [
      '1. Open each page in the browser.',
      '2. Open DevTools → Console tab.',
      '3. Check for any red errors or yellow deprecation warnings.',
    ],
    expected: 'Console shows zero PHP errors, zero JS errors, and zero deprecation warnings on all pages.',
    check: async ({ consoleErrors, html, url }) => {
      const phpPatterns = ['Warning:', 'Notice:', 'Fatal error:', 'Parse error:', 'Deprecated:', 'Strict Standards:'];
      const phpFound = phpPatterns.filter(p => html.includes(p));

      const ignoredJsPatterns = [
        'favicon', 'robots.txt', 'ERR_BLOCKED_BY_CLIENT', 'ERR_ABORTED',
        'google-analytics', 'gtag', 'fbq', 'recaptcha',
      ];
      const jsErrors = consoleErrors.filter(e =>
        !ignoredJsPatterns.some(ig => e.toLowerCase().includes(ig.toLowerCase()))
      );

      if (phpFound.length > 0) {
        return {
          passed: false,
          actual: `PHP error/warning found in page HTML: "${phpFound[0]}" — check server error logs.`,
          pageName: 'Page', pageUrl: url,
        };
      }
      if (jsErrors.length > 0) {
        return {
          passed: false,
          actual: `${jsErrors.length} JS console error(s) detected: "${jsErrors[0].slice(0, 120)}"`,
          pageName: 'Page', pageUrl: url,
        };
      }
      return {
        passed: true,
        actual: 'No PHP errors, JS errors, or deprecation warnings detected.',
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_02 — All Pages Return Valid HTTP Responses
  // ═══════════════════════════════════════════════════════════
  {
    id: 2,
    title: 'TC_02: Check All Pages Return Valid HTTP Responses (No 404/500)',
    category: 'Functionality',
    severity: 'Critical',
    pageType: 'all',
    steps: [
      '1. Navigate to every page linked in the site navigation and sitemap.',
      '2. Open DevTools → Network tab and observe HTTP status codes.',
    ],
    expected: 'Every page returns a 200 OK response. No 404, 500, or redirect loop responses.',
    check: async ({ html, title, url }) => {
      const titleLower = title.toLowerCase();
      const htmlLower = html.toLowerCase();

      const errorTitlePatterns = ['404', 'page not found', 'not found', '500', 'internal server error', 'error 404', 'forbidden', '403'];
      const errorHtmlPatterns = ['class="error-404"', 'id="error-404"', 'class="error-500"', 'wp-404', '"404"'];

      const titleHasError = errorTitlePatterns.some(p => titleLower.includes(p));
      const htmlHasError = errorHtmlPatterns.some(p => htmlLower.includes(p));

      if (titleHasError || htmlHasError) {
        return {
          passed: false,
          actual: `Page appears to return an error response. Page title: "${title}"`,
          pageName: 'Page', pageUrl: url,
        };
      }
      return {
        passed: true,
        actual: `Page loaded successfully. Title: "${title}"`,
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_03 — Favicon Renders Correctly
  // ═══════════════════════════════════════════════════════════
  {
    id: 3,
    title: 'TC_03: Confirm Favicon Renders Correctly Across Browsers and Devices',
    category: 'UI',
    severity: 'Low',
    pageType: 'homepage',
    runOnce: true,
    steps: [
      '1. Open the site in Chrome, Firefox, Safari, and Edge.',
      '2. Observe the browser tab for the favicon icon.',
      '3. Check on desktop and mobile browsers.',
    ],
    expected: 'Favicon is visible and correctly branded across all tested browsers and devices.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const selectors = [
          'link[rel="icon"]',
          'link[rel="shortcut icon"]',
          'link[rel="apple-touch-icon"]',
          'link[rel="apple-touch-icon-precomposed"]',
          'link[rel*="icon"]',
        ];
        for (const sel of selectors) {
          const el = document.querySelector(sel) as HTMLLinkElement | null;
          if (el) {
            const href = el.getAttribute('href') || '';
            return { found: true, href, rel: el.getAttribute('rel') };
          }
        }
        return { found: false, href: '' };
      });

      if (!result.found) {
        return {
          passed: false,
          actual: 'No favicon <link> element found in <head>. Browsers will show a default blank tab icon.',
          pageName: 'Home Page', pageUrl: url,
          targetSelector: 'head',
        };
      }
      return {
        passed: true,
        actual: `Favicon found: href="${result.href}" (rel="${result.rel}")`,
        pageName: 'Home Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_04 — Images Load Without 404 Errors, WebP Preferred
  // ═══════════════════════════════════════════════════════════
  {
    id: 4,
    title: 'TC_04: Verify All Images Load Without 404 Errors and Use Optimized Formats (WebP)',
    category: 'Performance',
    severity: 'High',
    pageType: 'all',
    steps: [
      '1. Open each page and inspect all images visually.',
      '2. Open DevTools → Network tab → filter by "Img".',
      '3. Check status codes and file formats for each image request.',
    ],
    expected: 'All images return 200 OK. Images are served in WebP format where possible. No broken image icons.',
    check: async ({ images, failedRequests, url }) => {
      const imageExtensions = /\.(jpg|jpeg|png|gif|webp|svg|avif|bmp|ico)(\?|$)/i;
      const failedImages = failedRequests.filter(r => imageExtensions.test(r));

      if (failedImages.length > 0) {
        return {
          passed: false,
          actual: `${failedImages.length} image(s) failed to load (404/error): "${failedImages[0].split('/').slice(-1)[0]}"`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'img',
        };
      }

      const nonWebpImages = images.filter(img =>
        img.src &&
        /\.(jpg|jpeg|png|gif)(\?|$)/i.test(img.src) &&
        !img.src.startsWith('data:') &&
        !img.src.includes('gravatar.com')
      );

      if (nonWebpImages.length > 5) {
        return {
          passed: false,
          actual: `${nonWebpImages.length} images are not in WebP/AVIF format. Example: "${nonWebpImages[0].src.split('/').slice(-1)[0]}". Consider converting to WebP for better performance.`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'img',
        };
      }

      return {
        passed: true,
        actual: `All ${images.length} image(s) loaded successfully. No broken images detected.`,
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_05 — Lazy Loading on Off-Screen Images and Iframes
  // ═══════════════════════════════════════════════════════════
  {
    id: 5,
    title: 'TC_05: Ensure Lazy Loading Is Implemented for Off-Screen Images and Iframes',
    category: 'Performance',
    severity: 'Medium',
    pageType: 'all',
    steps: [
      '1. Open DevTools → Network tab → filter by "Img" and "Media".',
      '2. Load the page and verify only above-the-fold images load immediately.',
      '3. Scroll down and confirm off-screen images load as they enter the viewport.',
      '4. Inspect <img> and <iframe> elements for loading="lazy" attribute.',
    ],
    expected: 'Off-screen images and iframes have loading="lazy". They do not load until scrolled into view.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const allImgs = Array.from(document.querySelectorAll('img')) as HTMLImageElement[];
        const allIframes = Array.from(document.querySelectorAll('iframe')) as HTMLIFrameElement[];

        const belowFoldImgs = allImgs.filter(img => {
          const rect = img.getBoundingClientRect();
          return rect.top > window.innerHeight && img.getAttribute('src') && !img.getAttribute('src')!.startsWith('data:');
        });

        const nonLazyImgs = belowFoldImgs.filter(img => img.getAttribute('loading') !== 'lazy');
        const nonLazyIframes = allIframes.filter(f =>
          f.getAttribute('loading') !== 'lazy' &&
          f.getAttribute('src') &&
          !f.getAttribute('src')!.includes('about:blank')
        );

        return {
          totalBelowFold: belowFoldImgs.length,
          nonLazyImgCount: nonLazyImgs.length,
          nonLazyIframeCount: nonLazyIframes.length,
          totalIframes: allIframes.length,
          exampleMissing: nonLazyImgs[0]?.getAttribute('src')?.split('/').slice(-1)[0] || '',
        };
      });

      if (result.totalBelowFold === 0 && result.totalIframes === 0) {
        return {
          passed: true,
          actual: 'No off-screen images or iframes found on this page — lazy loading not applicable.',
          pageName: 'Page', pageUrl: url,
        };
      }

      if (result.nonLazyImgCount > 0 || result.nonLazyIframeCount > 0) {
        const parts: string[] = [];
        if (result.nonLazyImgCount > 0) parts.push(`${result.nonLazyImgCount} off-screen image(s) missing loading="lazy"`);
        if (result.nonLazyIframeCount > 0) parts.push(`${result.nonLazyIframeCount} iframe(s) missing loading="lazy"`);
        return {
          passed: false,
          actual: `${parts.join(' and ')}. Example: "${result.exampleMissing}"`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'img',
        };
      }

      return {
        passed: true,
        actual: `Lazy loading correctly implemented on all ${result.totalBelowFold} off-screen image(s) and ${result.totalIframes} iframe(s).`,
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_06 — H2–H6 Tags Follow Consistent Styling
  // ═══════════════════════════════════════════════════════════
  {
    id: 6,
    title: 'TC_06: Ensure H2–H6 Tags Follow Consistent Styling as Per Design',
    category: 'UI',
    severity: 'Medium',
    pageType: 'all',
    steps: [
      '1. Open multiple pages (homepage, inner pages, blog posts).',
      '2. Inspect H2–H6 heading elements visually and via DevTools.',
      '3. Compare font size, weight, colour, and spacing against the design specification.',
    ],
    expected: 'All heading levels (H2–H6) use consistent typography and spacing across all pages.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const levels = ['H2', 'H3', 'H4', 'H5', 'H6'];
        const issues: string[] = [];

        for (const tag of levels) {
          const elements = Array.from(document.querySelectorAll(tag)) as HTMLElement[];
          if (elements.length === 0) continue;

          for (const el of elements.slice(0, 3)) {
            const inlineStyle = el.getAttribute('style') || '';
            const hasSuspiciousInline =
              inlineStyle.includes('font-size') ||
              inlineStyle.includes('font-family') ||
              inlineStyle.includes('color') ||
              inlineStyle.includes('font-weight');

            if (hasSuspiciousInline) {
              issues.push(`${tag} has inline style override: "${inlineStyle.slice(0, 60)}"`);
              break;
            }

            const computed = window.getComputedStyle(el);
            const fontSize = parseFloat(computed.fontSize);
            if (tag === 'H2' && fontSize < 16) {
              issues.push(`${tag} font-size (${fontSize}px) is unusually small — may not match design`);
              break;
            }
          }

          if (issues.length >= 2) break;
        }

        return { issues };
      });

      if (result.issues.length > 0) {
        return {
          passed: false,
          actual: `Heading style inconsistency detected: ${result.issues.join('; ')}`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'h2, h3, h4, h5, h6',
        };
      }

      return {
        passed: true,
        actual: 'H2–H6 headings appear to follow consistent styling with no inline overrides.',
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_07 — Dropdowns Appear on Hover/Click, No Overlap
  // ═══════════════════════════════════════════════════════════
  {
    id: 7,
    title: 'TC_07: Dropdowns Should Appear on Hover/Click and Not Overlap Other Content',
    category: 'Functionality',
    severity: 'High',
    pageType: 'homepage',
    runOnce: true,
    steps: [
      '1. Hover over (desktop) or tap (mobile) each navigation item that has a dropdown.',
      '2. Observe the dropdown menu appearing.',
      '3. Check that the dropdown does not overlap or hide page content.',
      '4. Move cursor away and confirm dropdown closes.',
    ],
    expected: 'Dropdown menus open correctly, display above page content with correct z-index, and close when dismissed.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const dropdownSelectors = [
          '.sub-menu', '.dropdown-menu', '.nav-dropdown', '.menu-item-has-children ul',
          '[class*="sub-menu"]', '[class*="dropdown-content"]', '[class*="mega-menu"]',
        ];

        for (const sel of dropdownSelectors) {
          const els = Array.from(document.querySelectorAll(sel)) as HTMLElement[];
          if (els.length === 0) continue;

          const el = els[0];
          const computed = window.getComputedStyle(el);
          const zIndex = parseInt(computed.zIndex);
          const position = computed.position;

          const hasValidPosition = position === 'absolute' || position === 'fixed';
          const hasValidZIndex = !isNaN(zIndex) && zIndex > 0;

          if (!hasValidPosition) {
            return { found: true, passed: false, issue: `Dropdown (${sel}) uses position="${position}" instead of absolute/fixed — may cause layout overlap` };
          }
          if (!hasValidZIndex) {
            return { found: true, passed: false, issue: `Dropdown (${sel}) has no z-index set — may overlap other content` };
          }
          return { found: true, passed: true, zIndex, position };
        }

        return { found: false, passed: true };
      });

      if (!result.found) {
        return {
          passed: true,
          actual: 'No dropdown sub-menus found on this page.',
          pageName: 'Home Page', pageUrl: url,
        };
      }
      if (!result.passed) {
        return {
          passed: false,
          actual: result.issue || 'Dropdown positioning issue detected.',
          pageName: 'Home Page', pageUrl: url,
          targetSelector: '.sub-menu, .dropdown-menu',
        };
      }
      return {
        passed: true,
        actual: `Dropdown menus found with correct positioning (position: ${result.position}, z-index: ${result.zIndex}).`,
        pageName: 'Home Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_08 — Hamburger Icon on Tablet/Mobile
  // ═══════════════════════════════════════════════════════════
  {
    id: 8,
    title: 'TC_08: On Tablet/Mobile, Hamburger Icon Must Appear in Header',
    category: 'Responsive',
    severity: 'Critical',
    pageType: 'homepage',
    runOnce: true,
    steps: [
      '1. Resize browser to 375px width (mobile).',
      '2. Observe the header navigation.',
      '3. Verify hamburger/menu icon is visible.',
    ],
    expected: 'Full desktop navigation is hidden and a hamburger icon is visible. Tapping opens the mobile menu.',
    check: async ({ page, url }) => {
      const savedVP = page.viewportSize();
      await page.setViewportSize({ width: 375, height: 812 });
      await page.evaluate(() => window.dispatchEvent(new Event('resize')));
      await page.waitForTimeout(600);

      const result = await page.evaluate(() => {
        const hamburgerSelectors = [
          '.hamburger', '.menu-toggle', '.navbar-toggler', '.burger',
          '[class*="hamburger"]', '[class*="mobile-menu-toggle"]', '[class*="nav-toggle"]',
          '[class*="menu-btn"]', '#mobile-menu-button', '#menu-toggle',
          'button[aria-label*="menu" i]', 'button[aria-label*="navigation" i]',
          'button[aria-controls*="menu" i]', 'button[aria-expanded]',
          '.wp-block-navigation__responsive-container-open',
        ];

        for (const sel of hamburgerSelectors) {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el) continue;
          const style = window.getComputedStyle(el);
          const isVisible =
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            style.opacity !== '0' &&
            el.offsetWidth > 0;
          if (isVisible) return { found: true, selector: sel };
        }
        return { found: false };
      });

      if (savedVP) await page.setViewportSize(savedVP);

      if (!result.found) {
        return {
          passed: false,
          actual: 'No visible hamburger/mobile menu toggle found at 375px viewport. Mobile navigation may be broken.',
          pageName: 'Home Page', pageUrl: url,
          screenshotViewport: { width: 375, height: 812 },
        };
      }
      return {
        passed: true,
        actual: `Hamburger menu toggle visible on mobile (selector: "${result.selector}").`,
        pageName: 'Home Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_09 — Sticky Menu Stays at Top During Scroll
  // ═══════════════════════════════════════════════════════════
  {
    id: 9,
    title: 'TC_09: Sticky Menu Remains at Top During Scroll and Does Not Block Content',
    category: 'UI',
    severity: 'High',
    pageType: 'homepage',
    runOnce: true,
    steps: [
      '1. Load any page with sufficient content to scroll.',
      '2. Scroll down the page slowly.',
      '3. Observe the navigation header position.',
      '4. Verify page content beneath the sticky menu is not hidden.',
    ],
    expected: 'Navigation sticks to the top during scroll. No content is hidden behind the header. No layout jump occurs.',
    check: async ({ page, url }) => {
      // ── Pass 1: check CSS position at page load ───────────────────────────
      const before = await page.evaluate(() => {
        const navSelectors = [
          'header', '.site-header', '#masthead', '#header',
          'nav', '.navbar', '.main-navigation', '#main-nav',
          '[class*="sticky"]', '[class*="fixed-header"]',
        ];
        for (const sel of navSelectors) {
          const el = document.querySelector(sel) as HTMLElement | null;
          if (!el || el.offsetHeight === 0) continue;
          const pos = window.getComputedStyle(el).position;
          if (pos === 'sticky' || pos === 'fixed') {
            return { found: true, method: `CSS position:${pos}`, selector: sel };
          }
        }
        return { found: false };
      });
      if (before.found) {
        return { passed: true, actual: `Sticky navigation detected via ${before.method} on "${before.selector}".`, pageName: 'Home Page', pageUrl: url };
      }

      // ── Pass 2: check Elementor / page-builder data-settings sticky ───────
      const elementorSticky = await page.evaluate(() => {
        const candidates = document.querySelectorAll('[data-settings]');
        for (const el of Array.from(candidates)) {
          const raw = el.getAttribute('data-settings') || '';
          if (raw.includes('"sticky":"top"') || raw.includes('"sticky":"bottom"') || raw.includes("'sticky':'top'")) {
            return { found: true, method: 'Elementor data-settings sticky', cls: el.className.toString().slice(0, 60) };
          }
        }
        // also check data-motion-fx or data-element_type with sticky keyword
        const stickyEls = document.querySelectorAll('[class*="elementor"][class*="sticky"], [data-sticky], [data-header-sticky]');
        if (stickyEls.length > 0) {
          return { found: true, method: 'page-builder sticky attribute', cls: stickyEls[0].className.toString().slice(0, 60) };
        }
        return { found: false };
      });
      if (elementorSticky.found) {
        return { passed: true, actual: `Sticky navigation detected via ${elementorSticky.method}.`, pageName: 'Home Page', pageUrl: url };
      }

      // ── Pass 3: scroll down and recheck — many themes add sticky via JS ───
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(700);

      const afterScroll = await page.evaluate(() => {
        // Check all elements — themes like Avada/Divi create a separate fixed overlay
        const all = Array.from(document.querySelectorAll('*')) as HTMLElement[];
        for (const el of all) {
          if (el.offsetHeight === 0 || el.offsetWidth === 0) continue;
          const s = window.getComputedStyle(el);
          if ((s.position === 'fixed' || s.position === 'sticky') && s.top === '0px') {
            const tag = el.tagName;
            const cls = el.className.toString().slice(0, 80);
            // Exclude known non-nav fixed elements (back-to-top, chat widgets, cookie bars)
            const isChatOrCookie = /chat|cookie|cta|whatsapp|back.?to.?top|scroll.?top/i.test(cls);
            if (!isChatOrCookie) {
              return { found: true, method: `JS-activated fixed element after scroll`, selector: `${tag}.${cls.split(' ')[0]}` };
            }
          }
        }

        // Check body/html classes added on scroll (common pattern in many themes)
        const bodyClass = document.body.className;
        const htmlClass = document.documentElement.className;
        const stickyBodyClass = /sticky|fixed|scrolled|has-sticky|is-sticky/i.test(bodyClass + ' ' + htmlClass);
        if (stickyBodyClass) {
          return { found: true, method: 'body class scroll-sticky pattern', selector: 'body/html class' };
        }

        return { found: false };
      });

      // Restore scroll position
      await page.evaluate(() => window.scrollTo(0, 0));

      if (afterScroll.found) {
        return { passed: true, actual: `Sticky navigation detected via ${afterScroll.method}.`, pageName: 'Home Page', pageUrl: url };
      }

      return {
        passed: false,
        actual: 'No sticky navigation detected via CSS position, Elementor data-settings, or JS scroll activation. The menu may not be sticky.',
        pageName: 'Home Page', pageUrl: url,
        targetSelector: 'header, nav',
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_10 — Every Nav Item Links to a Valid Destination
  // ═══════════════════════════════════════════════════════════
  {
    id: 10,
    title: 'TC_10: Every Nav Item Should Link to a Valid Destination (No 404s)',
    category: 'Navigation',
    severity: 'Critical',
    pageType: 'homepage',
    runOnce: true,
    steps: [
      '1. Click every item in the main navigation (including dropdowns).',
      '2. Note the destination URL and HTTP response.',
      '3. Repeat for footer navigation links.',
    ],
    expected: 'Every navigation link resolves to a valid page with a 200 OK response. No link leads to a 404 or error page.',
    check: async ({ page, url, links }) => {
      const origin = new URL(url).origin;

      const navLinks = links.filter(l => {
        if (!l.href) return false;
        if (l.href === '#' || l.href.startsWith('javascript:') || l.href.startsWith('mailto:') || l.href.startsWith('tel:')) return false;
        return true;
      });

      const broken: string[] = [];

      for (const link of navLinks.slice(0, 15)) {
        try {
          const fullUrl = link.href.startsWith('http') ? link.href : origin + link.href;
          const status: number = await page.evaluate(async (href: string) => {
            try {
              const r = await fetch(href, { method: 'HEAD', redirect: 'follow' });
              return r.status;
            } catch { return 0; }
          }, fullUrl);

          if (status === 404 || status === 500 || status === 410) {
            broken.push(`"${link.text || link.href}" → HTTP ${status}`);
          }
        } catch { /* skip */ }
      }

      if (broken.length > 0) {
        return {
          passed: false,
          actual: `${broken.length} broken navigation link(s) found: ${broken.slice(0, 3).join(', ')}`,
          pageName: 'Home Page', pageUrl: url,
        };
      }
      return {
        passed: true,
        actual: `All ${Math.min(navLinks.length, 15)} navigation links checked — no broken links found.`,
        pageName: 'Home Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_11 — External Links Open in New Tab with rel="noopener noreferrer"
  // ═══════════════════════════════════════════════════════════
  {
    id: 11,
    title: 'TC_11: External Links Must Open in New Tab with rel="noopener noreferrer"',
    category: 'Security',
    severity: 'High',
    pageType: 'all',
    steps: [
      '1. Identify all outbound/external links across the site.',
      '2. Click each external link and observe whether it opens in a new tab.',
      '3. Inspect the <a> element for target="_blank" and rel="noopener noreferrer".',
    ],
    expected: 'All external links open in a new tab and include target="_blank" and rel="noopener noreferrer".',
    check: async ({ page, url }) => {
      const origin = new URL(url).origin;

      const issues: string[] = await page.evaluate((originHost: string) => {
        const allLinks = Array.from(document.querySelectorAll('a[href]')) as HTMLAnchorElement[];
        const foundIssues: string[] = [];

        for (const a of allLinks) {
          const href = a.getAttribute('href') || '';
          if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || href === '#') continue;

          let isExternal = false;
          try {
            const parsed = new URL(href, window.location.origin);
            isExternal = parsed.origin !== originHost;
          } catch { continue; }

          if (!isExternal) continue;

          const target = a.getAttribute('target');
          const rel = (a.getAttribute('rel') || '').toLowerCase();
          const linkLabel = (a.textContent?.trim() || href).slice(0, 40);

          if (target !== '_blank') {
            foundIssues.push(`Missing target="_blank" on external link: "${linkLabel}"`);
          } else if (!rel.includes('noopener') || !rel.includes('noreferrer')) {
            foundIssues.push(`Missing rel="noopener noreferrer" on: "${linkLabel}" (rel="${rel}")`);
          }

          if (foundIssues.length >= 3) break;
        }
        return foundIssues;
      }, origin);

      if (issues.length > 0) {
        return {
          passed: false,
          actual: `${issues.length} external link(s) with security issues: ${issues[0]}`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'a[target="_blank"]',
        };
      }
      return {
        passed: true,
        actual: 'All external links correctly use target="_blank" and rel="noopener noreferrer".',
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_12 — Each Inner Page Has a Distinct and Descriptive H1
  // ═══════════════════════════════════════════════════════════
  {
    id: 12,
    title: 'TC_12: Each Inner Page Must Have a Distinct and Descriptive H1',
    category: 'SEO',
    severity: 'High',
    pageType: 'all',
    steps: [
      '1. Visit the homepage and note the H1 text.',
      '2. Navigate to each inner page.',
      '3. Inspect the H1 element on each page.',
      '4. Verify H1 text is unique and descriptive.',
    ],
    expected: 'Every page has exactly one H1 tag. Each H1 is unique and descriptive. No two pages share the same H1.',
    check: async ({ headings, url }) => {
      const h1s = headings.filter(h => h.tag === 'H1');

      if (h1s.length === 0) {
        return {
          passed: false,
          actual: 'No H1 tag found on this page. Every page must have exactly one H1 for SEO.',
          pageName: 'Page', pageUrl: url,
          targetSelector: 'main',
        };
      }

      if (h1s.length > 1) {
        const texts = h1s.map(h => `"${h.text.slice(0, 40)}"`).join(', ');
        return {
          passed: false,
          actual: `${h1s.length} H1 tags found on this page (only one allowed): ${texts}`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'h1',
        };
      }

      const h1Text = h1s[0].text.trim();

      if (h1Text.length < 3) {
        return {
          passed: false,
          actual: `H1 tag is present but has insufficient or empty text: "${h1Text}"`,
          pageName: 'Page', pageUrl: url,
          targetSelector: 'h1',
        };
      }

      return {
        passed: true,
        actual: `Single descriptive H1 found: "${h1Text.slice(0, 80)}"`,
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_13 — Content Managed via Gutenberg/Elementor (Not Hardcoded)
  // ═══════════════════════════════════════════════════════════
  {
    id: 13,
    title: 'TC_13: Main Content Areas Must Be Managed via Gutenberg/Elementor (Not Hardcoded)',
    category: 'Functionality',
    severity: 'Medium',
    pageType: 'all',
    steps: [
      '1. Log in to WordPress admin.',
      '2. Open key pages in the Gutenberg or Elementor editor.',
      '3. Verify content is editable via the page builder.',
      '4. Make a minor test edit, save, and confirm the change on frontend.',
    ],
    expected: 'All main content areas are built using Gutenberg blocks or Elementor widgets. No content is hardcoded in theme templates.',
    check: async ({ html, url }) => {
      const builders: Record<string, string[]> = {
        Gutenberg: ['wp-block-', 'class="wp-block', 'has-background', 'wp-element-'],
        Elementor: ['elementor-element', 'data-elementor', 'elementor-widget'],
        Divi: ['et_pb_', 'et-pb-', 'et_pb_section'],
        'Beaver Builder': ['fl-builder', 'fl-row', 'fl-col'],
        WPBakery: ['vc_row', 'wpb_wrapper', 'vc_column'],
        Brizy: ['brz-root', 'brz-container'],
        Oxygen: ['ct-section', 'oxygen-vsb'],
      };

      for (const [builder, patterns] of Object.entries(builders)) {
        if (patterns.some(p => html.includes(p))) {
          return {
            passed: true,
            actual: `Content is managed via ${builder} page builder (detected builder markup in HTML).`,
            pageName: 'Page', pageUrl: url,
          };
        }
      }

      return {
        passed: false,
        actual: 'No recognised page builder markup detected (Gutenberg, Elementor, Divi, Beaver Builder, WPBakery). Content may be hardcoded in theme templates.',
        pageName: 'Page', pageUrl: url,
      };
    },
  },

  // ═══════════════════════════════════════════════════════════
  // TC_14 — Navigation Logo Clickable and Redirects to Home Page
  // ═══════════════════════════════════════════════════════════
  {
    id: 14,
    title: 'TC_14: Navigation Website Main Logo Must Be Clickable and Redirect to Home Page',
    category: 'Navigation',
    severity: 'Critical',
    pageType: 'all',
    steps: [
      '1. Navigate to any inner page.',
      '2. Click on the website logo in the main navigation header.',
      '3. Observe the resulting URL and page.',
    ],
    expected: 'Clicking the logo from any page redirects the user to the site homepage. The logo link is functional and not broken.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const logoSelectors = [
          '.custom-logo-link',
          'a[rel="home"]',
          '.site-branding a',
          '.navbar-brand',
          '.logo a',
          '#logo a',
          'header .logo a',
          'header a[class*="logo"]',
          '.site-logo a',
          '.brand a',
        ];

        for (const sel of logoSelectors) {
          const el = document.querySelector(sel) as HTMLAnchorElement | null;
          if (!el) continue;
          const href = el.getAttribute('href') || '';
          return { found: true, href, selector: sel };
        }

        // Fallback: first <a> in header that wraps an <img>
        const headerLinks = Array.from(document.querySelectorAll('header a, .site-header a')) as HTMLAnchorElement[];
        for (const a of headerLinks) {
          if (a.querySelector('img') && a.offsetWidth > 0) {
            const href = a.getAttribute('href') || '';
            return { found: true, href, selector: 'header a > img (fallback)' };
          }
        }

        return { found: false, href: '' };
      });

      if (!result.found) {
        return {
          passed: false,
          actual: 'No logo link element found in the header. Logo may be decorative and not clickable.',
          pageName: 'Page', pageUrl: url,
          targetSelector: 'header',
        };
      }

      const origin = new URL(url).origin;
      const href = result.href;
      const isHome =
        href === '/' ||
        href === '' ||
        href === origin ||
        href === origin + '/' ||
        href === origin + '/index.php';

      if (!isHome) {
        return {
          passed: false,
          actual: `Logo link does not point to the homepage. href="${href}" — expected "/" or "${origin}"`,
          pageName: 'Page', pageUrl: url,
          targetSelector: result.selector,
        };
      }

      return {
        passed: true,
        actual: `Logo correctly links to homepage (href="${href}") via selector "${result.selector}".`,
        pageName: 'Page', pageUrl: url,
      };
    },
  },

];

export default WP_TEST_CASES;
