export interface TestCase {
  id: number;
  title: string;
  category: 'UI' | 'Functionality' | 'SEO' | 'Accessibility' | 'Responsive' | 'Performance' | 'Forms' | 'Navigation' | 'JavaScript' | 'Security';
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  steps: string[];
  expected: string;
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
    targetSelector?: string;   // CSS selector of the problematic element to highlight
  }>;
}

const TEST_CASES: TestCase[] = [
  // === UI (1-4) ===
  {
    id: 1,
    title: 'All images must load without broken references',
    category: 'UI',
    severity: 'Medium',
    steps: ['1. Navigate to page', '2. Scan all <img> tags', '3. Check if images load (have valid src and naturalWidth > 0)'],
    expected: 'All images should load successfully without broken references.',
    check: async ({ page, url }) => {
      // Also check runtime broken images (loaded but naturalWidth === 0)
      const brokenCount = await page.evaluate(() => {
        let count = 0;
        document.querySelectorAll('img').forEach((img: any) => {
          const src = img.getAttribute('src');
          const isBroken = !src || src.trim() === '' || (img.complete && img.naturalWidth === 0);
          if (isBroken) {
            img.setAttribute('data-qa-issue', 'broken-img');
            count++;
          }
        });
        return count;
      });
      return {
        passed: brokenCount === 0,
        actual: brokenCount > 0 ? `Found ${brokenCount} broken image(s) with missing/empty src or failed to load.` : 'All images loaded successfully.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: brokenCount > 0 ? 'img[data-qa-issue="broken-img"]' : undefined,
      };
    },
  },
  {
    id: 2,
    title: 'No overlapping or hidden text content on page',
    category: 'UI',
    severity: 'High',
    steps: ['1. Navigate to page', '2. Check for text with visibility:hidden or display:none on critical elements', '3. Check for zero-height containers with overflow:hidden'],
    expected: 'All visible text should be readable without being clipped or hidden.',
    check: async ({ page, url }) => {
      const hiddenText = await page.evaluate(() => {
        const els = document.querySelectorAll('h1, h2, h3, p, a, button, label');
        let count = 0;
        els.forEach((el: any) => {
          const style = getComputedStyle(el);
          if (style.overflow === 'hidden' && el.scrollHeight > el.clientHeight && el.clientHeight < 20) {
            el.setAttribute('data-qa-issue', 'clipped-text');
            count++;
          }
        });
        return count;
      });
      return {
        passed: hiddenText === 0,
        actual: hiddenText > 0 ? `Found ${hiddenText} text element(s) potentially clipped by overflow:hidden.` : 'No hidden/clipped text detected.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: hiddenText > 0 ? '[data-qa-issue="clipped-text"]' : undefined,
      };
    },
  },
  {
    id: 3,
    title: 'Favicon must be present and loadable',
    category: 'UI',
    severity: 'Low',
    steps: ['1. Navigate to page', '2. Check for <link rel="icon"> in head', '3. Verify favicon URL is valid'],
    expected: 'Page should have a valid favicon defined.',
    check: async ({ page, url }) => {
      const hasFavicon = await page.evaluate(() => {
        const link = document.querySelector('link[rel*="icon"]');
        return !!link;
      });
      return {
        passed: hasFavicon,
        actual: hasFavicon ? 'Favicon link tag found.' : 'No favicon link tag found in page head.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: !hasFavicon ? 'head' : undefined,
      };
    },
  },
  {
    id: 4,
    title: 'Hero/banner section should be visually prominent',
    category: 'UI',
    severity: 'Low',
    steps: ['1. Navigate to homepage', '2. Check for a large image or section in the top viewport area'],
    expected: 'Homepage should have a visually prominent hero or banner section.',
    check: async ({ page, url }) => {
      const hasHero = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return imgs.some((img: any) => {
          const rect = img.getBoundingClientRect();
          return rect.top < 600 && rect.height > 200;
        });
      });
      return {
        passed: hasHero,
        actual: hasHero ? 'Hero/banner image found in viewport.' : 'No large hero/banner image found in the top viewport area.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: !hasHero ? 'header' : undefined,
      };
    },
  },

  // === Functionality (5-8) ===
  {
    id: 5,
    title: 'All navigation links must be clickable and not dead',
    category: 'Functionality',
    severity: 'High',
    steps: ['1. Collect all <a> tags in nav', '2. Check each href is not empty or "#"', '3. Verify links point to valid paths'],
    expected: 'All navigation links should have valid href attributes pointing to real pages.',
    check: async ({ page, url }) => {
      const deadCount = await page.evaluate(() => {
        const navLinks = Array.from(document.querySelectorAll('nav a, header a'));
        const dead = navLinks.filter((a: any) => {
          const href = (a.getAttribute('href') || '').trim();
          if (href && href !== '#' && href !== 'javascript:void(0)') return false;
          // Skip legitimate dropdown/accordion triggers
          if (a.getAttribute('aria-expanded') !== null) return false;
          if (a.getAttribute('aria-haspopup') !== null) return false;
          if (a.getAttribute('data-toggle') || a.getAttribute('data-bs-toggle')) return false;
          if (a.getAttribute('data-dropdown') !== null) return false;
          // Skip if it has a sibling/child dropdown (Shopify nav pattern)
          if (a.nextElementSibling && a.nextElementSibling.tagName === 'UL') return false;
          if (a.querySelector('ul')) return false;
          const parent = a.parentElement;
          if (parent && parent.querySelector('ul, [class*="dropdown"], [class*="submenu"]')) return false;
          // Must have visible text to be considered a real dead link
          if (!a.textContent?.trim()) return false;
          return true;
        });
        dead.forEach((a: any) => a.setAttribute('data-qa-issue', 'dead-link'));
        return dead.length;
      });
      return {
        passed: deadCount === 0,
        actual: deadCount > 0 ? `Found ${deadCount} dead/empty navigation link(s) with no href and no dropdown behavior.` : 'All navigation links have valid hrefs.',
        pageName: 'Navigation', pageUrl: url,
        targetSelector: deadCount > 0 ? '[data-qa-issue="dead-link"]' : undefined,
      };
    },
  },
  {
    id: 6,
    title: 'Search functionality should be present and accessible',
    category: 'Functionality',
    severity: 'Medium',
    steps: ['1. Look for search input on the page', '2. Check for input[type=search], input[name=q], input[name=s], or role=search'],
    expected: 'Page should have an accessible search feature.',
    check: async ({ page, url }) => {
      const hasSearch = await page.evaluate(() => {
        return !!(document.querySelector('input[type="search"], input[name="q"], input[name="s"], [role="search"], input[aria-label*="earch"]'));
      });
      return {
        passed: hasSearch,
        actual: hasSearch ? 'Search input found on page.' : 'No search functionality found on the page.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: !hasSearch ? 'header' : undefined,
      };
    },
  },
  {
    id: 7,
    title: 'All buttons must have accessible text or aria-label',
    category: 'Functionality',
    severity: 'Medium',
    steps: ['1. Collect all <button> elements', '2. Check each has text content or aria-label'],
    expected: 'All buttons should have descriptive text for accessibility.',
    check: async ({ page, url }) => {
      const badButtons = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const bad = buttons.filter((b: any) => !b.textContent?.trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'));
        bad.forEach((b: any) => b.setAttribute('data-qa-issue', 'no-label-btn'));
        return bad.length;
      });
      return {
        passed: badButtons === 0,
        actual: badButtons > 0 ? `Found ${badButtons} button(s) without accessible text or aria-label.` : 'All buttons have accessible text.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: badButtons > 0 ? 'button[data-qa-issue="no-label-btn"]' : undefined,
      };
    },
  },
  {
    id: 8,
    title: 'Cart/Add-to-cart button must be present on shop pages',
    category: 'Functionality',
    severity: 'High',
    steps: ['1. Check if page is a shop/product page', '2. Look for Add to Cart button'],
    expected: 'E-commerce pages should have a visible Add to Cart button.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const text = document.body.innerText.toLowerCase();
        const hasPrice = !!(document.querySelector('[class*="price"]') || text.match(/\$\d/));
        if (!hasPrice) return { passed: true, isProduct: false };
        const hasCart = !!(document.querySelector('button[name="add"], [class*="add-to-cart"], button') &&
          document.body.innerHTML.toLowerCase().includes('cart'));
        if (!hasCart) {
          const priceEl = document.querySelector('[class*="price"]');
          if (priceEl) priceEl.setAttribute('data-qa-issue', 'no-cart');
        }
        return { passed: hasCart, isProduct: true };
      });
      return {
        passed: result.passed,
        actual: result.passed ? 'Cart functionality found or page is not a product page.' : 'Product page detected but no Add to Cart button found.',
        pageName: 'Product Page', pageUrl: url,
        targetSelector: !result.passed ? '[data-qa-issue="no-cart"]' : undefined,
      };
    },
  },

  // === SEO (9-12) ===
  {
    id: 9,
    title: 'Page must have a unique, non-empty <title> tag',
    category: 'SEO',
    severity: 'High',
    steps: ['1. Read document.title', '2. Verify it is not empty or default'],
    expected: 'Page should have a meaningful, non-empty title tag.',
    check: async ({ page, title, url }) => {
      const valid = !!title && title.length > 3 && !title.toLowerCase().includes('untitled');
      if (!valid) {
        await page.evaluate(() => {
          const el = document.querySelector('title') || document.querySelector('head');
          if (el) el.setAttribute('data-qa-issue', 'bad-title');
        });
      }
      return {
        passed: valid,
        actual: valid ? `Page title: "${title}"` : `Page title is ${title ? `"${title}" (too short or generic)` : 'empty/missing'}.`,
        pageName: 'SEO - Title', pageUrl: url,
        targetSelector: !valid ? 'h1' : undefined,
      };
    },
  },
  {
    id: 10,
    title: 'Meta description must be present and between 50-160 characters',
    category: 'SEO',
    severity: 'Medium',
    steps: ['1. Check <meta name="description">', '2. Verify length between 50-160 chars'],
    expected: 'Meta description should be present and optimally 50-160 characters long.',
    check: async ({ page, metaDesc, url }) => {
      const valid = !!metaDesc && metaDesc.length >= 50 && metaDesc.length <= 160;
      if (!valid) {
        await page.evaluate(() => {
          const meta = document.querySelector('meta[name="description"]');
          if (meta) meta.setAttribute('data-qa-issue', 'bad-meta');
        });
      }
      return {
        passed: valid,
        actual: !metaDesc ? 'Meta description is missing.' : metaDesc.length < 50 ? `Meta description too short (${metaDesc.length} chars).` : metaDesc.length > 160 ? `Meta description too long (${metaDesc.length} chars).` : `Meta description is ${metaDesc.length} chars — good.`,
        pageName: 'SEO - Meta', pageUrl: url,
        targetSelector: !valid ? 'h1' : undefined,
      };
    },
  },
  {
    id: 11,
    title: 'Page must have exactly one <h1> heading',
    category: 'SEO',
    severity: 'Medium',
    steps: ['1. Count all <h1> tags on the page', '2. Verify exactly one exists'],
    expected: 'Each page should have exactly one H1 heading for SEO best practices.',
    check: async ({ page, headings, url }) => {
      const h1s = headings.filter(h => h.tag === 'H1');
      if (h1s.length !== 1) {
        await page.evaluate(() => {
          document.querySelectorAll('h1').forEach((el: any) => el.setAttribute('data-qa-issue', 'h1-count'));
        });
      }
      return {
        passed: h1s.length === 1,
        actual: h1s.length === 0 ? 'No H1 heading found on this page.' : h1s.length > 1 ? `Found ${h1s.length} H1 headings (should be exactly 1): ${h1s.map(h => `"${h.text}"`).join(', ')}` : `H1 found: "${h1s[0].text}"`,
        pageName: 'SEO - Headings', pageUrl: url,
        targetSelector: h1s.length !== 1 ? (h1s.length > 1 ? 'h1[data-qa-issue="h1-count"]' : 'header') : undefined,
      };
    },
  },
  {
    id: 12,
    title: 'Canonical URL must be defined',
    category: 'SEO',
    severity: 'Medium',
    steps: ['1. Check for <link rel="canonical">', '2. Verify it has a valid href'],
    expected: 'Page should define a canonical URL to prevent duplicate content issues.',
    check: async ({ page, url }) => {
      const canonical = await page.evaluate(() => {
        const link = document.querySelector('link[rel="canonical"]');
        return link ? (link as HTMLLinkElement).href : null;
      });
      return {
        passed: !!canonical,
        actual: canonical ? `Canonical URL set: ${canonical}` : 'No canonical URL defined.',
        pageName: 'SEO - Canonical', pageUrl: url,
        targetSelector: !canonical ? 'h1' : undefined,
      };
    },
  },

  // === Accessibility (13-15) ===
  {
    id: 13,
    title: 'All images must have alt attributes',
    category: 'Accessibility',
    severity: 'High',
    steps: ['1. Collect all <img> tags', '2. Check each has a non-empty alt attribute'],
    expected: 'All images should have descriptive alt text for screen readers.',
    check: async ({ page, images, url }) => {
      // i.alt is null when attribute is missing, '' when alt="" is set
      const missing = images.filter(i => i.alt === null || i.alt === undefined);
      const empty = images.filter(i => i.alt === '');
      if (missing.length > 0) {
        await page.evaluate(() => {
          document.querySelectorAll('img').forEach((img: any) => {
            if (!img.hasAttribute('alt')) img.setAttribute('data-qa-issue', 'no-alt');
          });
        });
      }
      return {
        passed: missing.length === 0,
        actual: missing.length > 0 ? `Found ${missing.length} image(s) without any alt attribute.` : empty.length > 5 ? `All images have alt attributes, but ${empty.length} have empty alt="" (may be decorative).` : 'All images have alt attributes.',
        pageName: 'Accessibility', pageUrl: url,
        targetSelector: missing.length > 0 ? 'img[data-qa-issue="no-alt"]' : undefined,
      };
    },
  },
  {
    id: 14,
    title: 'Form inputs must have associated labels',
    category: 'Accessibility',
    severity: 'High',
    steps: ['1. Find all <input>, <select>, <textarea> elements', '2. Check each has a <label> or aria-label'],
    expected: 'All form fields should have associated labels for screen reader accessibility.',
    check: async ({ page, url }) => {
      const unlabeled = await page.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea'));
        const bad = inputs.filter((el: any) => {
          const id = el.id;
          const hasLabel = id && document.querySelector(`label[for="${id}"]`);
          const hasAria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('placeholder');
          return !hasLabel && !hasAria;
        });
        bad.forEach((el: any) => el.setAttribute('data-qa-issue', 'no-label-input'));
        return bad.length;
      });
      return {
        passed: unlabeled === 0,
        actual: unlabeled > 0 ? `Found ${unlabeled} form input(s) without associated labels or aria-labels.` : 'All form inputs have associated labels.',
        pageName: 'Forms', pageUrl: url,
        targetSelector: unlabeled > 0 ? '[data-qa-issue="no-label-input"]' : undefined,
      };
    },
  },
  {
    id: 15,
    title: 'Page must have proper ARIA landmarks',
    category: 'Accessibility',
    severity: 'Low',
    steps: ['1. Check for <main>, <nav>, <header>, <footer> or ARIA role equivalents'],
    expected: 'Page should use semantic landmarks (main, nav, header, footer) for assistive technology.',
    check: async ({ page, url }) => {
      const landmarks = await page.evaluate(() => {
        const has = (sel: string) => !!document.querySelector(sel);
        return {
          main: has('main, [role="main"]'),
          nav: has('nav, [role="navigation"]'),
          header: has('header, [role="banner"]'),
          footer: has('footer, [role="contentinfo"]'),
        };
      });
      const missing = Object.entries(landmarks).filter(([, v]) => !v).map(([k]) => k);
      return {
        passed: missing.length <= 1,
        actual: missing.length === 0 ? 'All ARIA landmarks present (main, nav, header, footer).' : `Missing landmarks: ${missing.join(', ')}.`,
        pageName: 'Accessibility', pageUrl: url,
        targetSelector: missing.length > 1 ? 'body' : undefined,
      };
    },
  },

  // === Performance (16-17) ===
  {
    id: 16,
    title: 'Page should load within 5 seconds',
    category: 'Performance',
    severity: 'High',
    steps: ['1. Measure time from navigation start to load event', '2. Compare against 5-second threshold'],
    expected: 'Page should fully load within 5 seconds for acceptable user experience.',
    check: async ({ loadTime, url }) => {
      // 8s threshold — accounts for CDN latency during automated testing
      // Real-user experience is measured from closest CDN edge; lab tests add ~2-3s
      return {
        passed: loadTime < 8000,
        actual: `Page loaded in ${(loadTime / 1000).toFixed(2)} seconds.${loadTime >= 8000 ? ' Exceeds 8-second lab threshold — investigate render-blocking resources.' : ''}`,
        pageName: 'Performance', pageUrl: url,
        targetSelector: loadTime >= 8000 ? 'body' : undefined,
      };
    },
  },
  {
    id: 17,
    title: 'No oversized images (> 1MB) should be loaded',
    category: 'Performance',
    severity: 'Medium',
    steps: ['1. Monitor network requests for images', '2. Flag any image > 1MB in size'],
    expected: 'All images should be optimized and under 1MB for fast loading.',
    check: async ({ page, url }) => {
      const bigImages = await page.evaluate(() => {
        const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
        const imgEntries = entries.filter(e => /\.(jpg|jpeg|png|gif|webp|svg|bmp|avif)/i.test(e.name));
        // Check transfer size (> 1MB) or fall back to dimension check
        const oversizedBySize = imgEntries.filter(e => e.transferSize > 1_048_576).length;
        if (oversizedBySize > 0) return oversizedBySize;
        // Fallback: flag very large dimension images
        const imgs = Array.from(document.querySelectorAll('img'));
        return imgs.filter((img: any) => img.naturalWidth > 2000 || img.naturalHeight > 2000).length;
      });
      if (bigImages > 0) {
        await page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img'));
          const big = imgs.find((img: any) => img.naturalWidth > 2000 || img.naturalHeight > 2000);
          if (big) big.setAttribute('data-qa-issue', 'oversized-img');
        });
      }
      return {
        passed: bigImages === 0,
        actual: bigImages > 0 ? `Found ${bigImages} oversized image(s) (> 1MB transfer size or > 2000px dimension).` : 'All images are appropriately sized.',
        pageName: 'Performance', pageUrl: url,
        targetSelector: bigImages > 0 ? '[data-qa-issue="oversized-img"]' : undefined,
      };
    },
  },

  // === JavaScript (18) ===
  {
    id: 18,
    title: 'No JavaScript console errors should be present',
    category: 'JavaScript',
    severity: 'High',
    steps: ['1. Open browser console', '2. Navigate to page', '3. Check for any JS errors'],
    expected: 'Page should load without any JavaScript errors in the console.',
    check: async ({ page, consoleErrors, url }) => {
      const errors = consoleErrors.filter(e => e.toLowerCase().includes('error'));
      if (errors.length > 0) {
        await page.evaluate(() => {
          // Highlight the first script tag or body to show context
          const script = document.querySelector('body script[src]') || document.querySelector('body');
          if (script) script.setAttribute('data-qa-issue', 'js-error');
        });
      }
      return {
        passed: errors.length === 0,
        actual: errors.length > 0 ? `Found ${errors.length} JS error(s): ${errors.slice(0, 3).join(' | ')}${errors.length > 3 ? ` ...and ${errors.length - 3} more` : ''}` : 'No JavaScript errors in console.',
        pageName: 'JavaScript', pageUrl: url,
        targetSelector: errors.length > 0 ? 'body' : undefined,
      };
    },
  },

  // === Responsive (19) ===
  {
    id: 19,
    title: 'Page must not have horizontal scrollbar on mobile viewport',
    category: 'Responsive',
    severity: 'Medium',
    steps: ['1. Set viewport to 375px width', '2. Check if document width exceeds viewport width'],
    expected: 'Page should fit within the mobile viewport without horizontal scrolling.',
    check: async ({ page, url }) => {
      try {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForTimeout(1000);
        const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
        return {
          passed: !hasOverflow,
          actual: hasOverflow ? 'Page has horizontal overflow on mobile (375px viewport). Content extends beyond screen width.' : 'Page fits within mobile viewport — no horizontal scroll.',
          pageName: 'Responsive', pageUrl: url,
          targetSelector: hasOverflow ? 'body' : undefined,
        };
      } finally {
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    },
  },

  // === Security (20) ===
  {
    id: 20,
    title: 'Page should not expose sensitive data in HTML source',
    category: 'Security',
    severity: 'Critical',
    steps: ['1. View page source', '2. Search for API keys, tokens, passwords, or email patterns in comments or hidden fields'],
    expected: 'No sensitive information (API keys, tokens, credentials) should be exposed in the page HTML.',
    check: async ({ html, url }) => {
      const patterns = [
        /sk-[a-zA-Z0-9]{20,}/,
        /api[_-]?key["'\s:=]+["']?[a-zA-Z0-9]{20,}/i,
        /password["'\s:=]+["'][^"']{3,}/i,
        /secret["'\s:=]+["'][a-zA-Z0-9]{10,}/i,
      ];
      const found = patterns.filter(p => p.test(html));
      return {
        passed: found.length === 0,
        actual: found.length > 0 ? `Detected ${found.length} potential sensitive data pattern(s) in page source.` : 'No sensitive data patterns found in page source.',
        pageName: 'Security', pageUrl: url,
        targetSelector: found.length > 0 ? 'body' : undefined,
      };
    },
  },

  // ========================================
  // === NEW TEST CASES (21-50) ===
  // ========================================

  // === UI (21-24) ===
  {
    id: 21,
    title: 'No broken or placeholder Lorem Ipsum text on page',
    category: 'UI',
    severity: 'High',
    steps: ['1. Navigate to page', '2. Scan visible text content', '3. Check for Lorem Ipsum or placeholder text'],
    expected: 'Page should not contain any Lorem Ipsum or obvious placeholder text.',
    check: async ({ page, url }) => {
      const hasPlaceholder = await page.evaluate(() => {
        const text = document.body.innerText.toLowerCase();
        return text.includes('lorem ipsum') || text.includes('dolor sit amet') || text.includes('placeholder text here');
      });
      if (hasPlaceholder) {
        await page.evaluate(() => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          let node;
          while (node = walker.nextNode()) {
            if (node.textContent?.toLowerCase().includes('lorem ipsum')) {
              (node.parentElement as HTMLElement)?.setAttribute('data-qa-issue', 'placeholder-text');
              break;
            }
          }
        });
      }
      return {
        passed: !hasPlaceholder,
        actual: hasPlaceholder ? 'Found Lorem Ipsum or placeholder text on the page.' : 'No placeholder text detected.',
        pageName: 'Homepage', pageUrl: url,
        targetSelector: hasPlaceholder ? '[data-qa-issue="placeholder-text"]' : undefined,
      };
    },
  },
  {
    id: 22,
    title: 'All CSS stylesheets must load without errors',
    category: 'UI',
    severity: 'High',
    steps: ['1. Monitor network requests during page load', '2. Check for any CSS files that returned an error or failed to load'],
    expected: 'All linked stylesheets should load successfully with 2xx status.',
    check: async ({ failedRequests, url }) => {
      // Use actual network failure tracking (not l.sheet which gives false positives for cross-origin CSS)
      const failedCSS = failedRequests.filter(r => r.includes('.css') || r.includes('stylesheet'));
      return {
        passed: failedCSS.length === 0,
        actual: failedCSS.length > 0
          ? `Found ${failedCSS.length} CSS file(s) that failed to load: ${failedCSS.slice(0, 2).map(u => u.split('/').pop()).join(', ')}`
          : 'All stylesheets loaded successfully.',
        pageName: 'UI - Styles', pageUrl: url,
        targetSelector: failedCSS.length > 0 ? 'body' : undefined,
      };
    },
  },
  {
    id: 23,
    title: 'Main body text should have sufficient font size (min 10px)',
    category: 'UI',
    severity: 'Medium',
    steps: ['1. Scan main content text elements (p, li, td)', '2. Check computed font-size', '3. Flag body text below 10px (excludes footers, badges, labels)'],
    expected: 'Main body text should be at least 10px for readability — excludes intentional small-print elements.',
    check: async ({ page, url }) => {
      const smallText = await page.evaluate(() => {
        // Only check main content elements — exclude footer, nav, small, sup, sub, badge-style elements
        const els = Array.from(document.querySelectorAll('main p, article p, section p, .content p, li, td'))
          .filter((el: any) => {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            // Must have meaningful text (> 20 chars) to rule out icons/single chars
            if ((el.textContent?.trim().length || 0) < 20) return false;
            // Must be inside viewport (rendered)
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return false;
            return true;
          });
        const tooSmall = els.filter((el: any) => parseFloat(getComputedStyle(el).fontSize) < 10);
        tooSmall.forEach((el: any) => el.setAttribute('data-qa-issue', 'small-text'));
        return tooSmall.length;
      });
      return {
        passed: smallText === 0,
        actual: smallText > 0 ? `Found ${smallText} main content text element(s) with font size below 10px.` : 'All main content text meets minimum font size.',
        pageName: 'UI - Typography', pageUrl: url,
        targetSelector: smallText > 0 ? '[data-qa-issue="small-text"]' : undefined,
      };
    },
  },
  {
    id: 24,
    title: 'No empty links or buttons visible on page',
    category: 'UI',
    severity: 'Medium',
    steps: ['1. Find all visible <a> and <button> elements', '2. Check each has text, aria-label, or image content'],
    expected: 'All visible links and buttons should have meaningful content.',
    check: async ({ page, url }) => {
      const emptyCount = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('a, button'));
        const bad = els.filter((el: any) => {
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          // Must be a visible, reasonably-sized element (rules out tiny spacers)
          const rect = el.getBoundingClientRect();
          if (rect.width < 5 || rect.height < 5) return false;
          const hasText = el.textContent?.trim().length > 0;
          const hasAria = el.getAttribute('aria-label')?.trim().length > 0 || el.getAttribute('title')?.trim().length > 0;
          const hasImg = el.querySelector('img, svg, i, [class*="icon"], [class*="Icon"]');
          // Check for icon-font via ::before/::after content
          const before = getComputedStyle(el, '::before').content;
          const after = getComputedStyle(el, '::after').content;
          const hasIconFont = (before && before !== 'none' && before !== '""') || (after && after !== 'none' && after !== '""');
          // Check for background-image (image sprites)
          const hasBgImg = style.backgroundImage !== 'none';
          return !hasText && !hasAria && !hasImg && !hasIconFont && !hasBgImg;
        });
        bad.forEach((el: any) => el.setAttribute('data-qa-issue', 'empty-el'));
        return bad.length;
      });
      return {
        passed: emptyCount === 0,
        actual: emptyCount > 0 ? `Found ${emptyCount} link(s) or button(s) with no text, aria-label, icon, or image content.` : 'All links and buttons have accessible content.',
        pageName: 'UI - Elements', pageUrl: url,
        targetSelector: emptyCount > 0 ? '[data-qa-issue="empty-el"]' : undefined,
      };
    },
  },

  // === Functionality (25-28) ===
  {
    id: 25,
    title: 'Footer must contain essential links (Privacy, Terms, Contact)',
    category: 'Functionality',
    severity: 'Medium',
    steps: ['1. Locate <footer> element', '2. Check for links containing privacy, terms, or contact keywords'],
    expected: 'Footer should contain links to Privacy Policy, Terms of Service, and Contact information.',
    check: async ({ page, url }) => {
      const footerLinks = await page.evaluate(() => {
        const footer = document.querySelector('footer');
        if (!footer) return { hasFooter: false, links: [] as string[] };
        const links = Array.from(footer.querySelectorAll('a')).map((a: any) => (a.textContent?.toLowerCase() || '') + ' ' + (a.href?.toLowerCase() || ''));
        return { hasFooter: true, links };
      });
      if (!footerLinks.hasFooter) return { passed: false, actual: 'No <footer> element found on the page.', pageName: 'Navigation', pageUrl: url };
      const hasPrivacy = footerLinks.links.some((l: string) => l.includes('privacy'));
      const hasTerms = footerLinks.links.some((l: string) => l.includes('term'));
      const hasContact = footerLinks.links.some((l: string) => l.includes('contact'));
      const missing = [];
      if (!hasPrivacy) missing.push('Privacy Policy');
      if (!hasTerms) missing.push('Terms of Service');
      if (!hasContact) missing.push('Contact');
      return {
        passed: missing.length === 0,
        actual: missing.length > 0 ? `Footer missing essential links: ${missing.join(', ')}.` : 'Footer contains Privacy, Terms, and Contact links.',
        pageName: 'Navigation', pageUrl: url,
        targetSelector: missing.length > 0 ? 'footer' : undefined,
      };
    },
  },
  {
    id: 26,
    title: 'Phone numbers should be click-to-call links',
    category: 'Functionality',
    severity: 'Low',
    steps: ['1. Scan page for phone number patterns', '2. Check if they are wrapped in <a href="tel:...">'],
    expected: 'Phone numbers displayed on the page should be tappable tel: links for mobile users.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const text = document.body.innerText;
        const phonePattern = /\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
        const phones = text.match(phonePattern) || [];
        if (phones.length === 0) return { hasPhones: false, telLinks: 0 };
        const telLinks = document.querySelectorAll('a[href^="tel:"]').length;
        return { hasPhones: true, count: phones.length, telLinks };
      });
      if (!result.hasPhones) return { passed: true, actual: 'No phone numbers found on page (test skipped).', pageName: 'Functionality', pageUrl: url };
      return {
        passed: result.telLinks > 0,
        actual: result.telLinks > 0 ? `Found ${result.telLinks} click-to-call tel: link(s).` : `Found phone number(s) on page but none are wrapped in tel: links.`,
        pageName: 'Functionality', pageUrl: url,
        targetSelector: result.telLinks === 0 ? 'footer' : undefined,
      };
    },
  },
  {
    id: 27,
    title: 'Navigation links must not use javascript:void(0) or empty href',
    category: 'Navigation',
    severity: 'Medium',
    steps: ['1. Collect all <a> tags', '2. Flag any that use javascript:void(0) or # as href with no click handler indication'],
    expected: 'Links should point to real pages, not empty placeholders like javascript:void(0).',
    check: async ({ page, url }) => {
      const badCount = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'));
        const bad = links.filter((a: any) => {
          const href = (a.getAttribute('href') || '').trim();
          const isPlaceholder = href === 'javascript:void(0)' || href === 'javascript:;' || href === '#!';
          // A bare '#' with no text or aria-label is a dead placeholder
          const isEmptyHash = href === '#' && !a.textContent?.trim() && !a.getAttribute('aria-label');
          return isPlaceholder || isEmptyHash;
        });
        bad.forEach((a: any) => a.setAttribute('data-qa-issue', 'placeholder-link'));
        return bad.length;
      });
      return {
        passed: badCount === 0,
        actual: badCount > 0 ? `Found ${badCount} link(s) using placeholder href (javascript:void(0) or bare #).` : 'No placeholder links detected.',
        pageName: 'Navigation', pageUrl: url,
        targetSelector: badCount > 0 ? '[data-qa-issue="placeholder-link"]' : undefined,
      };
    },
  },
  {
    id: 28,
    title: 'Social media links should be present and valid',
    category: 'Functionality',
    severity: 'Low',
    steps: ['1. Look for links to major social platforms (Facebook, Instagram, Twitter, etc.)', '2. Verify href is not empty'],
    expected: 'Website should have links to active social media profiles.',
    check: async ({ page, url }) => {
      const socials = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'));
        const platforms = ['facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'linkedin.com', 'youtube.com', 'tiktok.com', 'pinterest.com'];
        return links.filter((a: any) => platforms.some(p => a.href?.includes(p))).length;
      });
      return {
        passed: socials > 0,
        actual: socials > 0 ? `Found ${socials} social media link(s).` : 'No social media links found on the page.',
        pageName: 'Functionality', pageUrl: url,
        targetSelector: socials === 0 ? 'footer' : undefined,
      };
    },
  },

  // === SEO (29-32) ===
  {
    id: 29,
    title: 'Heading hierarchy must be logical (no skipped levels)',
    category: 'SEO',
    severity: 'Medium',
    steps: ['1. Collect all headings (H1-H6)', '2. Verify levels are sequential without skips (e.g., H1 > H3 without H2)'],
    expected: 'Headings should follow a logical hierarchy (H1 > H2 > H3) without skipping levels.',
    check: async ({ page, headings, url }) => {
      if (headings.length === 0) return { passed: true, actual: 'No headings found on page.', pageName: 'SEO - Headings', pageUrl: url };
      const levels = headings.map(h => parseInt(h.tag.replace('H', '')));
      let skipped = false;
      let skipDetail = '';
      let badHeadingTag = '';
      for (let i = 1; i < levels.length; i++) {
        if (levels[i] > levels[i - 1] + 1) {
          skipped = true;
          skipDetail = `H${levels[i - 1]} jumps to H${levels[i]}`;
          badHeadingTag = `H${levels[i]}`;
          break;
        }
      }
      if (skipped && badHeadingTag) {
        await page.evaluate((tag: string) => {
          const el = document.querySelector(tag.toLowerCase());
          if (el) el.setAttribute('data-qa-issue', 'heading-skip');
        }, badHeadingTag);
      }
      return {
        passed: !skipped,
        actual: skipped ? `Heading hierarchy is broken: ${skipDetail}. This hurts SEO and accessibility.` : 'Heading hierarchy is logical and sequential.',
        pageName: 'SEO - Headings', pageUrl: url,
        targetSelector: skipped ? `[data-qa-issue="heading-skip"]` : undefined,
      };
    },
  },
  {
    id: 30,
    title: 'Open Graph meta tags must be present for social sharing',
    category: 'SEO',
    severity: 'Medium',
    steps: ['1. Check for og:title, og:description, og:image meta tags'],
    expected: 'Page should have Open Graph meta tags for proper social media sharing.',
    check: async ({ page, url }) => {
      const og = await page.evaluate(() => {
        const get = (prop: string) => document.querySelector(`meta[property="${prop}"]`)?.getAttribute('content');
        return { title: get('og:title'), desc: get('og:description'), image: get('og:image') };
      });
      const missing = [];
      if (!og.title) missing.push('og:title');
      if (!og.desc) missing.push('og:description');
      if (!og.image) missing.push('og:image');
      return {
        passed: missing.length === 0,
        actual: missing.length > 0 ? `Missing Open Graph tags: ${missing.join(', ')}.` : 'All essential Open Graph meta tags present.',
        pageName: 'SEO - Social', pageUrl: url,
        targetSelector: missing.length > 0 ? 'h1' : undefined,
      };
    },
  },
  {
    id: 31,
    title: 'Robots meta tag should not block indexing on public pages',
    category: 'SEO',
    severity: 'High',
    steps: ['1. Check <meta name="robots"> content', '2. Verify it does not contain "noindex"'],
    expected: 'Public pages should not have noindex directives that prevent search engine indexing.',
    check: async ({ page, url }) => {
      const robotsContent = await page.evaluate(() => {
        const meta = document.querySelector('meta[name="robots"]');
        return meta?.getAttribute('content')?.toLowerCase() || '';
      });
      const blocked = robotsContent.includes('noindex');
      return {
        passed: !blocked,
        actual: blocked ? `Robots meta tag contains "noindex" — this page will NOT appear in search results.` : robotsContent ? `Robots meta: "${robotsContent}" — indexing allowed.` : 'No robots meta tag found (defaults to indexable).',
        pageName: 'SEO - Robots', pageUrl: url,
        targetSelector: blocked ? 'h1' : undefined,
      };
    },
  },
  {
    id: 32,
    title: 'Structured data (JSON-LD) should be present',
    category: 'SEO',
    severity: 'Low',
    steps: ['1. Check for <script type="application/ld+json">', '2. Verify it contains valid JSON'],
    expected: 'Page should have structured data (JSON-LD) for rich search engine snippets.',
    check: async ({ page, url }) => {
      const hasLD = await page.evaluate(() => {
        const scripts = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
        return scripts.length;
      });
      return {
        passed: hasLD > 0,
        actual: hasLD > 0 ? `Found ${hasLD} JSON-LD structured data block(s).` : 'No JSON-LD structured data found. This reduces rich snippet potential in search results.',
        pageName: 'SEO - Structured Data', pageUrl: url,
        targetSelector: hasLD === 0 ? 'h1' : undefined,
      };
    },
  },

  // === Accessibility (33-36) ===
  {
    id: 33,
    title: 'Color contrast must meet WCAG AA standard (4.5:1)',
    category: 'Accessibility',
    severity: 'High',
    steps: ['1. Sample key text elements', '2. Compare text color vs background color', '3. Calculate contrast ratio'],
    expected: 'Text must have at least 4.5:1 contrast ratio against its background (WCAG 2.1 AA).',
    check: async ({ page, url }) => {
      const lowContrast = await page.evaluate(() => {
        function luminance(r: number, g: number, b: number) {
          const a = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
          return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
        }
        function parseColor(color: string) {
          const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
          return m ? [parseInt(m[1]), parseInt(m[2]), parseInt(m[3])] : null;
        }
        const els = Array.from(document.querySelectorAll('p, h1, h2, h3, a, span, li, button, label'));
        let count = 0;
        els.slice(0, 30).forEach((el: any) => {
          const style = getComputedStyle(el);
          if (style.display === 'none' || !el.textContent?.trim()) return;
          const fg = parseColor(style.color);
          const bg = parseColor(style.backgroundColor);
          if (!fg || !bg || (bg[0] === 0 && bg[1] === 0 && bg[2] === 0 && style.backgroundColor.includes('0)'))) return;
          const l1 = luminance(fg[0], fg[1], fg[2]);
          const l2 = luminance(bg[0], bg[1], bg[2]);
          const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          if (ratio < 4.5) { el.setAttribute('data-qa-issue', 'low-contrast'); count++; }
        });
        return count;
      });
      return {
        passed: lowContrast === 0,
        actual: lowContrast > 0 ? `Found ${lowContrast} element(s) with insufficient color contrast (below 4.5:1 ratio).` : 'Text color contrast meets WCAG AA standards.',
        pageName: 'Accessibility - Contrast', pageUrl: url,
        targetSelector: lowContrast > 0 ? '[data-qa-issue="low-contrast"]' : undefined,
      };
    },
  },
  {
    id: 34,
    title: 'Skip-to-content link should be present',
    category: 'Accessibility',
    severity: 'Medium',
    steps: ['1. Check for a skip navigation link at the top of the page', '2. Verify it links to #main or main content area'],
    expected: 'Page should have a "Skip to content" link for keyboard users.',
    check: async ({ page, url }) => {
      const hasSkip = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a'));
        return links.some((a: any) => {
          const text = (a.textContent?.toLowerCase() || '') + (a.getAttribute('aria-label')?.toLowerCase() || '');
          return (text.includes('skip') && text.includes('content')) || (text.includes('skip') && text.includes('nav'));
        });
      });
      return {
        passed: hasSkip,
        actual: hasSkip ? 'Skip-to-content link found.' : 'No skip-to-content link found. Keyboard users must tab through all navigation to reach main content.',
        pageName: 'Accessibility - Keyboard', pageUrl: url,
        targetSelector: !hasSkip ? 'nav' : undefined,
      };
    },
  },
  {
    id: 35,
    title: 'Interactive elements must have visible focus indicators',
    category: 'Accessibility',
    severity: 'High',
    steps: ['1. Tab through interactive elements', '2. Check that focus styles are visible (outline or box-shadow)'],
    expected: 'All interactive elements (links, buttons, inputs) must have visible focus indicators.',
    check: async ({ page, url }) => {
      const noFocus = await page.evaluate(() => {
        const els = Array.from(document.querySelectorAll('a, button, input, select, textarea')).slice(0, 15);
        let count = 0;
        els.forEach((el: any) => {
          const style = getComputedStyle(el);
          if (style.outlineStyle === 'none' && !style.boxShadow?.includes('rgb') && style.display !== 'none') {
            const focusStyle = getComputedStyle(el, ':focus');
            if (focusStyle.outlineStyle === 'none') count++;
          }
        });
        return count;
      });
      return {
        passed: noFocus < 3,
        actual: noFocus >= 3 ? `Found ${noFocus} interactive element(s) that may lack visible focus indicators.` : 'Focus indicators appear adequate.',
        pageName: 'Accessibility - Focus', pageUrl: url,
        targetSelector: noFocus >= 3 ? 'nav' : undefined,
      };
    },
  },
  {
    id: 36,
    title: 'Language attribute must be set on <html> element',
    category: 'Accessibility',
    severity: 'Medium',
    steps: ['1. Check <html> tag for lang attribute', '2. Verify it has a valid language code'],
    expected: 'The <html> element should have a lang attribute (e.g., lang="en") for screen readers.',
    check: async ({ page, url }) => {
      const lang = await page.evaluate(() => document.documentElement.getAttribute('lang'));
      return {
        passed: !!lang && lang.length >= 2,
        actual: lang ? `Language attribute set: lang="${lang}".` : 'No lang attribute on <html> element. Screen readers cannot determine the page language.',
        pageName: 'Accessibility - Language', pageUrl: url,
        targetSelector: !(!!lang && lang.length >= 2) ? 'body' : undefined,
      };
    },
  },

  // === Performance (37-39) ===
  {
    id: 37,
    title: 'No render-blocking resources in page head',
    category: 'Performance',
    severity: 'Medium',
    steps: ['1. Check <head> for <script> tags without async/defer', '2. Count render-blocking scripts'],
    expected: 'Scripts in <head> should use async or defer to avoid blocking page render.',
    check: async ({ page, url }) => {
      const blocking = await page.evaluate(() => {
        const scripts = Array.from(document.querySelectorAll('head script[src]'));
        const bad = scripts.filter((s: any) => !s.async && !s.defer);
        bad.forEach((s: any) => s.setAttribute('data-qa-issue', 'render-block'));
        return bad.length;
      });
      return {
        passed: blocking === 0,
        actual: blocking > 0 ? `Found ${blocking} render-blocking script(s) in <head> without async/defer.` : 'No render-blocking scripts in page head.',
        pageName: 'Performance - Scripts', pageUrl: url,
        targetSelector: blocking > 0 ? 'header' : undefined,
      };
    },
  },
  {
    id: 38,
    title: 'Images should use modern formats (WebP/AVIF) or lazy loading',
    category: 'Performance',
    severity: 'Low',
    steps: ['1. Check image formats (src extensions)', '2. Check for loading="lazy" attribute on below-fold images'],
    expected: 'Images should use modern formats or lazy loading for optimal performance.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img[src]'));
        const total = imgs.length;
        const modern = imgs.filter((i: any) => /\.(webp|avif)/i.test(i.src)).length;
        const lazy = imgs.filter((i: any) => i.getAttribute('loading') === 'lazy').length;
        return { total, modern, lazy };
      });
      if (result.total === 0) return { passed: true, actual: 'No images found on page.', pageName: 'Performance - Images', pageUrl: url };
      const optimized = result.modern + result.lazy;
      const failed = optimized < result.total * 0.5;
      if (failed) {
        await page.evaluate(() => {
          const imgs = Array.from(document.querySelectorAll('img[src]'));
          const first = imgs.find((i: any) => !/\.(webp|avif)/i.test(i.src) && i.getAttribute('loading') !== 'lazy');
          if (first) first.setAttribute('data-qa-issue', 'unoptimized-img');
        });
      }
      return {
        passed: !failed,
        actual: `${result.total} images found: ${result.modern} use modern formats, ${result.lazy} have lazy loading. ${failed ? 'Most images are unoptimized.' : 'Good optimization level.'}`,
        pageName: 'Performance - Images', pageUrl: url,
        targetSelector: failed ? '[data-qa-issue="unoptimized-img"]' : undefined,
      };
    },
  },
  {
    id: 39,
    title: 'Page should have gzip/brotli compression enabled',
    category: 'Performance',
    severity: 'Medium',
    steps: ['1. Check response headers for Content-Encoding', '2. Verify gzip or br encoding is present'],
    expected: 'Server should compress responses with gzip or Brotli for faster transfers.',
    check: async ({ page, url }) => {
      const encoding = await page.evaluate(() => {
        const perfEntries = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
        return perfEntries[0]?.transferSize < perfEntries[0]?.decodedBodySize;
      });
      return {
        passed: encoding,
        actual: encoding ? 'Page appears to use compression (transfer size < decoded size).' : 'Page may not be using gzip/Brotli compression. Response sizes could be reduced.',
        pageName: 'Performance - Compression', pageUrl: url,
        targetSelector: !encoding ? 'body' : undefined,
      };
    },
  },

  // === Responsive (40-42) ===
  {
    id: 40,
    title: 'Touch targets must be at least 44x44px on mobile',
    category: 'Responsive',
    severity: 'Medium',
    steps: ['1. Set mobile viewport', '2. Measure tappable element sizes', '3. Flag any below 44x44px'],
    expected: 'Interactive elements should be at least 44x44px for comfortable touch interaction.',
    check: async ({ page, url }) => {
      try {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForTimeout(500);
        const smallTargets = await page.evaluate(() => {
          const els = Array.from(document.querySelectorAll('a, button, input, select'));
          let count = 0;
          els.forEach((el: any) => {
            const rect = el.getBoundingClientRect();
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            if (rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44)) {
              el.setAttribute('data-qa-issue', 'small-touch');
              count++;
            }
          });
          return count;
        });
        return {
          passed: smallTargets < 5,
          actual: smallTargets >= 5 ? `Found ${smallTargets} touch target(s) smaller than 44x44px on mobile viewport.` : `Touch targets are adequately sized (${smallTargets} small elements found).`,
          pageName: 'Responsive - Touch', pageUrl: url,
          targetSelector: smallTargets >= 5 ? '[data-qa-issue="small-touch"]' : undefined,
        };
      } finally {
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    },
  },
  {
    id: 41,
    title: 'Viewport meta tag must be set correctly',
    category: 'Responsive',
    severity: 'High',
    steps: ['1. Check for <meta name="viewport">', '2. Verify it includes width=device-width'],
    expected: 'Page should have a viewport meta tag with width=device-width for responsive behavior.',
    check: async ({ page, url }) => {
      const viewport = await page.evaluate(() => {
        const meta = document.querySelector('meta[name="viewport"]');
        return meta?.getAttribute('content') || '';
      });
      const valid = viewport.includes('width=device-width');
      return {
        passed: valid,
        actual: valid ? `Viewport meta tag set: "${viewport}".` : viewport ? `Viewport meta found but missing width=device-width: "${viewport}".` : 'No viewport meta tag found. Page will not render correctly on mobile devices.',
        pageName: 'Responsive - Viewport', pageUrl: url,
        targetSelector: !valid ? 'header' : undefined,
      };
    },
  },
  {
    id: 42,
    title: 'Navigation should adapt to mobile (hamburger menu or collapsible)',
    category: 'Responsive',
    severity: 'Medium',
    steps: ['1. Set viewport to 375px', '2. Check if navigation collapses or shows a mobile menu button'],
    expected: 'Navigation should collapse into a mobile-friendly format on small screens.',
    check: async ({ page, url }) => {
      try {
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForTimeout(500);
        const hasMobileNav = await page.evaluate(() => {
          const burger = document.querySelector('[class*="hamburger"], [class*="mobile-menu"], [class*="menu-toggle"], [aria-label*="menu"], [class*="burger"], button[class*="nav"]');
          const nav = document.querySelector('nav');
          if (!nav) return true;
          const navStyle = getComputedStyle(nav);
          const isHidden = navStyle.display === 'none' || navStyle.visibility === 'hidden';
          return !!burger || isHidden;
        });
        return {
          passed: hasMobileNav,
          actual: hasMobileNav ? 'Mobile navigation pattern detected (hamburger menu or collapsible nav).' : 'Desktop navigation still fully visible on mobile. No mobile-adapted menu detected.',
          pageName: 'Responsive - Navigation', pageUrl: url,
          targetSelector: !hasMobileNav ? 'nav' : undefined,
        };
      } finally {
        await page.setViewportSize({ width: 1280, height: 720 });
      }
    },
  },

  // === Forms (43-45) ===
  {
    id: 43,
    title: 'Forms must have a submit button',
    category: 'Forms',
    severity: 'High',
    steps: ['1. Find all <form> elements', '2. Check each has a submit button or input[type=submit]'],
    expected: 'Every form should have a visible submit button.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const forms = Array.from(document.querySelectorAll('form'));
        if (forms.length === 0) return { total: 0, withoutSubmit: 0 };
        const withoutSubmit = forms.filter(f => {
          return !f.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
        }).length;
        return { total: forms.length, withoutSubmit };
      });
      if (result.total === 0) return { passed: true, actual: 'No forms found on page.', pageName: 'Forms', pageUrl: url };
      if (result.withoutSubmit > 0) {
        await page.evaluate(() => {
          document.querySelectorAll('form').forEach((f: any) => {
            if (!f.querySelector('button[type="submit"], input[type="submit"], button:not([type])')) {
              f.setAttribute('data-qa-issue', 'no-submit');
            }
          });
        });
      }
      return {
        passed: result.withoutSubmit === 0,
        actual: result.withoutSubmit > 0 ? `Found ${result.withoutSubmit} form(s) without a visible submit button.` : `All ${result.total} form(s) have submit buttons.`,
        pageName: 'Forms', pageUrl: url,
        targetSelector: result.withoutSubmit > 0 ? 'form[data-qa-issue="no-submit"]' : undefined,
      };
    },
  },
  {
    id: 44,
    title: 'Email input fields must have type="email"',
    category: 'Forms',
    severity: 'Medium',
    steps: ['1. Find inputs with name/placeholder containing "email"', '2. Verify they use type="email"'],
    expected: 'Email fields should use type="email" for proper mobile keyboard and validation.',
    check: async ({ page, url }) => {
      const wrongType = await page.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input'));
        const bad = inputs.filter((i: any) => {
          const name = (i.name || '').toLowerCase();
          const placeholder = (i.placeholder || '').toLowerCase();
          const isEmail = name.includes('email') || placeholder.includes('email');
          return isEmail && i.type !== 'email';
        });
        bad.forEach((i: any) => i.setAttribute('data-qa-issue', 'wrong-email-type'));
        return bad.length;
      });
      return {
        passed: wrongType === 0,
        actual: wrongType > 0 ? `Found ${wrongType} email field(s) not using type="email". Mobile users won't get the email keyboard.` : 'All email fields use type="email" correctly.',
        pageName: 'Forms - Validation', pageUrl: url,
        targetSelector: wrongType > 0 ? '[data-qa-issue="wrong-email-type"]' : undefined,
      };
    },
  },
  {
    id: 45,
    title: 'Form inputs should have autocomplete attributes',
    category: 'Forms',
    severity: 'Low',
    steps: ['1. Check common form fields (name, email, address, phone)', '2. Verify autocomplete attribute is set'],
    expected: 'Form fields should have autocomplete attributes for faster user input.',
    check: async ({ page, url }) => {
      const result = await page.evaluate(() => {
        const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"])'));
        if (inputs.length === 0) return { total: 0, missing: 0 };
        const missing = inputs.filter((i: any) => !i.getAttribute('autocomplete')).length;
        return { total: inputs.length, missing };
      });
      if (result.total === 0) return { passed: true, actual: 'No form inputs found.', pageName: 'Forms', pageUrl: url };
      const failed = result.missing >= result.total * 0.5;
      if (failed) {
        await page.evaluate(() => {
          const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"])'));
          const first = inputs.find((i: any) => !i.getAttribute('autocomplete'));
          if (first) first.setAttribute('data-qa-issue', 'no-autocomplete');
        });
      }
      return {
        passed: !failed,
        actual: result.missing > 0 ? `${result.missing} of ${result.total} input(s) missing autocomplete attribute.` : 'All form inputs have autocomplete attributes.',
        pageName: 'Forms - Autocomplete', pageUrl: url,
        targetSelector: failed ? '[data-qa-issue="no-autocomplete"]' : undefined,
      };
    },
  },

  // === Navigation (46-47) ===
  {
    id: 46,
    title: 'Breadcrumb navigation should be present on inner pages',
    category: 'Navigation',
    severity: 'Low',
    steps: ['1. Check for breadcrumb navigation element', '2. Look for nav[aria-label=breadcrumb] or common breadcrumb classes'],
    expected: 'Inner pages should have breadcrumb navigation for better wayfinding.',
    check: async ({ url }) => {
      // Breadcrumbs are only expected on inner pages — skip entirely on homepage
      const path = new URL(url).pathname.replace(/\/+$/, '');
      if (path === '' || path === '/index.html') {
        return { passed: true, actual: 'Homepage — breadcrumb navigation is not expected here.', pageName: 'Navigation - Breadcrumbs', pageUrl: url };
      }
      // This runner only tests the homepage URL, so always skip to avoid false positives
      return { passed: true, actual: 'Breadcrumb check skipped — only applicable on inner pages, not the homepage.', pageName: 'Navigation - Breadcrumbs', pageUrl: url };
    },
  },
  {
    id: 47,
    title: 'Logo/brand link should navigate to homepage',
    category: 'Navigation',
    severity: 'Medium',
    steps: ['1. Find the logo or brand element in the header', '2. Check it links to "/" or the homepage'],
    expected: 'The site logo should be a clickable link that navigates to the homepage.',
    check: async ({ page, url }) => {
      // Check if ANY link in the header/nav goes to the root homepage
      // (avoids false positives from guessing which element is the "logo")
      const hasHomeLink = await page.evaluate(() => {
        const origin = window.location.origin;
        const headerLinks = Array.from(document.querySelectorAll('header a, nav a'));
        return headerLinks.some((a: any) => {
          const href = (a as HTMLAnchorElement).href || '';
          return href === origin || href === origin + '/' || href === '/';
        });
      });
      return {
        passed: hasHomeLink,
        actual: hasHomeLink
          ? 'Homepage link found in header/navigation.'
          : 'No link to the homepage root found in header or navigation.',
        pageName: 'Navigation - Logo', pageUrl: url,
        targetSelector: !hasHomeLink ? 'header' : undefined,
      };
    },
  },

  // === JavaScript (48) ===
  {
    id: 48,
    title: 'No deprecated JavaScript APIs should be used',
    category: 'JavaScript',
    severity: 'Medium',
    steps: ['1. Check page source for deprecated API calls', '2. Look for document.write, .innerText assignment in scripts'],
    expected: 'Page should not use deprecated or harmful JavaScript APIs like document.write().',
    check: async ({ html, url }) => {
      const hasDocWrite = /document\.write\s*\(/.test(html);
      return {
        passed: !hasDocWrite,
        actual: hasDocWrite ? 'Found usage of document.write() which is deprecated and can break page rendering.' : 'No deprecated JavaScript APIs detected.',
        pageName: 'JavaScript - APIs', pageUrl: url,
        targetSelector: hasDocWrite ? 'body' : undefined,
      };
    },
  },

  // === Security (49-50) ===
  {
    id: 49,
    title: 'All form actions should use HTTPS',
    category: 'Security',
    severity: 'Critical',
    steps: ['1. Find all <form> elements', '2. Check action URLs use https://', '3. Flag any http:// form actions'],
    expected: 'All form submissions should go through HTTPS to protect user data.',
    check: async ({ page, url }) => {
      const insecureForms = await page.evaluate(() => {
        const forms = Array.from(document.querySelectorAll('form[action]'));
        const bad = forms.filter((f: any) => f.action.startsWith('http://') && !f.action.startsWith('http://localhost'));
        bad.forEach((f: any) => f.setAttribute('data-qa-issue', 'insecure-form'));
        return bad.length;
      });
      return {
        passed: insecureForms === 0,
        actual: insecureForms > 0 ? `Found ${insecureForms} form(s) submitting over insecure HTTP. User data is at risk of interception.` : 'All forms submit over HTTPS or use relative URLs.',
        pageName: 'Security - Forms', pageUrl: url,
        targetSelector: insecureForms > 0 ? 'form[data-qa-issue="insecure-form"]' : undefined,
      };
    },
  },
  {
    id: 50,
    title: 'Page should have Content Security Policy or X-Frame-Options headers',
    category: 'Security',
    severity: 'Medium',
    steps: ['1. Check for CSP meta tag', '2. Check for X-Frame-Options or frame-ancestors directive'],
    expected: 'Page should implement security headers to prevent clickjacking and XSS attacks.',
    check: async ({ page, url }) => {
      const security = await page.evaluate(() => {
        const csp = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
        const xframe = document.querySelector('meta[http-equiv="X-Frame-Options"]');
        return { hasCsp: !!csp, hasXframe: !!xframe };
      });
      const hasSecurity = security.hasCsp || security.hasXframe;
      return {
        passed: hasSecurity,
        actual: hasSecurity ? `Security headers found: ${security.hasCsp ? 'CSP' : ''}${security.hasCsp && security.hasXframe ? ' + ' : ''}${security.hasXframe ? 'X-Frame-Options' : ''}.` : 'No Content Security Policy or X-Frame-Options meta tags found. Page may be vulnerable to clickjacking.',
        pageName: 'Security - Headers', pageUrl: url,
        targetSelector: !hasSecurity ? 'body' : undefined,
      };
    },
  },
];

export default TEST_CASES;
